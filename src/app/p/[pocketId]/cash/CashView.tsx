"use client";

import { ClientTabList } from "@/components/ClientTabList";
import {
  Button,
  Field,
  Input,
  makeStyles,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  Spinner,
  Tab,
  Text,
  tokens,
  Tooltip,
} from "@fluentui/react-components";
import { Add20Regular, ArrowDownload20Regular, Calculator20Regular, Delete20Regular, Edit20Regular, Money24Regular } from "@fluentui/react-icons";
import { useMemo, useRef, useState, useTransition } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { createPlatform, deleteTransaction, reconcilePlatform, saveTransaction, setWeeklyLimit } from "@/app/actions/pocket";
import { useChartColors } from "@/components/chartColors";
import { Meter, meterStatus } from "@/components/Meter";
import { PlatformFields } from "@/components/PlatformForm";
import { Amount, AmountField, CategorySelect, categoryLabel, DateField, EmptyState, FormDialog, PageHeader, Surface, useNotify, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { addDays, formatDay, formatShortDate, formatWeek, parseISO, weekStart } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import { isSpending, TX_KIND_LABEL, type Platform, type Tx } from "@/lib/types";
import { TransferDialog } from "../transfers/TransferDialog";

const useStyles = makeStyles({
  tabs: { marginBottom: "16px" },
  grid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)",
    gap: "16px",
    alignItems: "start",
    "@media (max-width: 960px)": { gridTemplateColumns: "1fr" },
  },
  col: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
  hero: { display: "flex", flexDirection: "column", gap: "14px" },
  heroTop: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "8px 24px" },
  big: { display: "flex", flexDirection: "column", gap: "2px" },
  muted: { color: tokens.colorNeutralForeground3 },
  over: { color: tokens.colorPaletteRedForeground1 },
  warn: { color: tokens.colorPaletteDarkOrangeForeground1 },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "12px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    paddingTop: "12px",
    "@media (max-width: 520px)": { gridTemplateColumns: "1fr 1fr" },
  },
  stat: { display: "flex", flexDirection: "column", gap: "2px" },
  quick: {
    display: "grid",
    gridTemplateColumns: "150px minmax(0, 1fr) minmax(0, 1fr) auto",
    alignItems: "end",
    gap: "12px",
    "& > *": { minWidth: 0 },
    "@media (max-width: 760px)": { gridTemplateColumns: "1fr 1fr" },
  },
  quickWide: { "@media (max-width: 760px)": { gridColumn: "1 / -1" } },
  day: { display: "flex", justifyContent: "space-between", padding: "10px 0 4px", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
  tx: { display: "flex", alignItems: "center", gap: "12px", minHeight: "40px", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
  grow: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
  chart: { height: "220px", marginLeft: "-12px" },
});

export function CashView({
  pocket,
  today,
  thisWeek,
  weeks,
  txs,
  lastCount,
}: {
  pocket: PocketContext;
  today: string;
  thisWeek: string;
  weeks: number;
  txs: Tx[];
  lastCount: Record<string, string>;
}) {
  const s = useStyles();
  const cash = pocket.platforms.filter((p) => p.kind === "cash" && !p.archived);
  const [selectedId, setSelectedId] = useState(cash[0]?.id ?? "");
  const platform = cash.find((p) => p.id === selectedId) ?? cash[0];

  if (!platform) {
    return (
      <>
        <PageHeader title="Cash this week" description="Set a weekly cash limit and see how much you have left to spend." />
        <Surface>
          <EmptyState
            action={
              pocket.canEdit && (
                <FormDialog
                  trigger={<Button appearance="primary" icon={<Add20Regular />}>Add cash</Button>}
                  title="Add cash"
                  submitLabel="Add"
                  success="Cash added"
                  onSubmit={(fd) => createPlatform(pocket.id, fd)}
                >
                  <PlatformFields baseCurrency={pocket.baseCurrency} defaultKind="cash" />
                </FormDialog>
              )
            }
          >
            You haven&apos;t added cash as a platform yet. Add it with what you hold today and a weekly limit.
          </EmptyState>
        </Surface>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Cash this week"
        description={`${formatWeek(thisWeek)}. Log cash as you spend it; when you lose track, count what's left and the gap is recorded for you.`}
      />
      {cash.length > 1 && (
        <ClientTabList selectedValue={platform.id} onTabSelect={(_, d) => setSelectedId(String(d.value))} className={s.tabs}>
          {cash.map((c) => (
            <Tab key={c.id} value={c.id}>
              {c.name}
            </Tab>
          ))}
        </ClientTabList>
      )}
      <CashPlatform
        key={platform.id}
        pocket={pocket}
        platform={platform}
        today={today}
        thisWeek={thisWeek}
        weeks={weeks}
        txs={txs.filter((t) => t.platformId === platform.id)}
        lastCount={lastCount[platform.id]}
      />
    </>
  );
}

function CashPlatform({
  pocket,
  platform,
  today,
  thisWeek,
  weeks,
  txs,
  lastCount,
}: {
  pocket: PocketContext;
  platform: Platform;
  today: string;
  thisWeek: string;
  weeks: number;
  txs: Tx[];
  lastCount?: string;
}) {
  const s = useStyles();
  const colors = useChartColors();
  const { run } = useRun();
  const notify = useNotify();
  const [counting, setCounting] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [formKey, setFormKey] = useState(0);
  const cur = platform.currency;
  const limit = platform.weeklyLimit;
  // Where a top-up usually comes from: the non-cash platform holding the most money, same currency first.
  const topUpFrom = pocket.platforms
    .filter((p) => !p.archived && p.id !== platform.id)
    .sort(
      (a, b) =>
        Number(b.currency === cur) - Number(a.currency === cur) ||
        Number(a.kind === "cash") - Number(b.kind === "cash") ||
        b.balance - a.balance,
    )[0];

  const weekly = useMemo(() => {
    const buckets = new Map<string, number>();
    for (let i = weeks - 1; i >= 0; i--) buckets.set(addDays(thisWeek, -7 * i), 0);
    for (const t of txs) {
      if (!isSpending(t)) continue;
      const w = weekStart(t.occurredOn);
      if (buckets.has(w)) buckets.set(w, buckets.get(w)! - t.amount);
    }
    return [...buckets.entries()].map(([week, spent]) => ({ week, label: formatShortDate(week), spent }));
  }, [txs, thisWeek, weeks]);

  const spent = weekly[weekly.length - 1]?.spent ?? 0;
  const thisWeekTx = txs.filter((t) => t.occurredOn >= thisWeek);
  const untracked = thisWeekTx.filter((t) => t.kind === "adjustment" && t.amount < 0).reduce((a, t) => a - t.amount, 0);
  const daysLeft = 7 - Math.round((parseISO(today).getTime() - parseISO(thisWeek).getTime()) / 86400000);
  const left = limit != null ? limit - spent : null;
  const perDay = left != null && left > 0 ? left / daysLeft : 0;
  const status = limit != null ? meterStatus(spent, limit) : "ok";
  const pastWeeks = weekly.slice(0, -1).filter((w) => w.spent > 0);
  const avg = pastWeeks.length ? pastWeeks.reduce((a, w) => a + w.spent, 0) / pastWeeks.length : 0;
  const daysSinceCount = lastCount ? Math.round((parseISO(today).getTime() - parseISO(lastCount).getTime()) / 86400000) : null;

  const dayMap = new Map<string, Tx[]>();
  for (const t of thisWeekTx) dayMap.set(t.occurredOn, [...(dayMap.get(t.occurredOn) ?? []), t]);
  const byDay = [...dayMap.entries()];

  const quickAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("kind", "expense");
    fd.set("platformId", platform.id);
    start(async () => {
      const r = await saveTransaction(pocket.id, null, fd);
      if (r.ok) {
        notify(`${formatAmount(Number(String(fd.get("amount")).replace(",", ".")), cur)} logged`);
        // Fluent inputs hold their own state: remount the form to clear it, then refocus.
        setFormKey((k) => k + 1);
        requestAnimationFrame(() => (formRef.current?.elements.namedItem("amount") as HTMLInputElement | null)?.focus());
      } else notify(r.error, "error");
    });
  };

  return (
    <div className={s.grid}>
      <div className={s.col}>
        <Surface>
          <div className={s.hero}>
            <div className={s.heroTop}>
              <div className={s.big}>
                <Text size={300} className={s.muted}>
                  Spent this week
                </Text>
                <Text size={900} weight="semibold" className="num">
                  {formatAmount(spent, cur)}
                </Text>
              </div>
              {limit != null ? (
                <div className={s.big} style={{ textAlign: "right" }}>
                  <Text size={300} className={s.muted}>
                    Weekly limit {formatAmount(limit, cur)}
                  </Text>
                  <Text size={500} weight="semibold" className={`num ${status === "over" ? s.over : status === "warn" ? s.warn : s.ok}`}>
                    {left! >= 0 ? `${formatAmount(left!, cur)} left` : `${formatAmount(-left!, cur)} over`}
                  </Text>
                </div>
              ) : null}
            </div>
            {limit != null ? (
              <Meter used={spent} limit={limit} label="Cash spent this week against the weekly limit" />
            ) : (
              <MessageBar intent="info">
                <MessageBarBody>Set a weekly limit to see how much you can still spend.</MessageBarBody>
                {pocket.canEdit && (
                  <MessageBarActions>
                    <Button size="small" onClick={() => setLimitOpen(true)}>
                      Set limit
                    </Button>
                  </MessageBarActions>
                )}
              </MessageBar>
            )}
            <div className={s.stats}>
              <div className={s.stat}>
                <Text size={200} className={s.muted}>
                  {limit != null && left! > 0 ? `Per day, ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : "Days left this week"}
                </Text>
                <Text weight="semibold" className="num">
                  {limit != null && left! > 0 ? formatAmount(perDay, cur) : daysLeft}
                </Text>
              </div>
              <div className={s.stat}>
                <Text size={200} className={s.muted}>
                  Cash on hand
                </Text>
                <Text weight="semibold" className="num">
                  {formatAmount(platform.balance, cur)}
                </Text>
              </div>
              <div className={s.stat}>
                <Text size={200} className={s.muted}>
                  Untracked (found by counting)
                </Text>
                <Text weight="semibold" className="num">
                  {formatAmount(untracked, cur)}
                </Text>
              </div>
            </div>
            {pocket.canEdit && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {topUpFrom && (
                  <TransferDialog
                    key={platform.id}
                    pocketId={pocket.id}
                    platforms={pocket.platforms}
                    title={`Top up ${platform.name}`}
                    defaults={{ fromId: topUpFrom.id, toId: platform.id }}
                    trigger={
                      <Button appearance="primary" icon={<ArrowDownload20Regular />}>
                        Top up from a platform
                      </Button>
                    }
                  />
                )}
                <Button icon={<Calculator20Regular />} onClick={() => setCounting(true)}>
                  Count my cash
                </Button>
                {limit != null && (
                  <Button appearance="subtle" icon={<Edit20Regular />} onClick={() => setLimitOpen(true)}>
                    Change limit
                  </Button>
                )}
              </div>
            )}
          </div>
        </Surface>

        {daysSinceCount == null || daysSinceCount >= 7 ? (
          <MessageBar intent="warning">
            <MessageBarBody>
              {daysSinceCount == null
                ? "You haven't counted this cash yet. Count it once a week to catch spending you forgot to log."
                : `Last counted ${daysSinceCount} days ago. Count it to catch spending you forgot to log.`}
            </MessageBarBody>
            {pocket.canEdit && (
              <MessageBarActions>
                <Button size="small" onClick={() => setCounting(true)}>
                  Count now
                </Button>
              </MessageBarActions>
            )}
          </MessageBar>
        ) : null}

        {pocket.canEdit && (
          <Surface title="Log a cash expense">
            <form key={formKey} ref={formRef} onSubmit={quickAdd} className={s.quick}>
              <Field label="Amount" required>
                <Input name="amount" inputMode="decimal" autoComplete="off" required className="num" contentAfter={<Text size={200}>{cur === "MGA" ? "Ar" : cur}</Text>} />
              </Field>
              <Field label="What for">
                <Input name="description" placeholder="e.g. Bread, taxi-be" autoComplete="off" />
              </Field>
              <div className={s.quickWide}>
                <CategorySelect categories={pocket.categories} />
              </div>
              <input type="hidden" name="date" value={today} />
              <Button appearance="primary" type="submit" icon={pending ? <Spinner size="tiny" /> : <Money24Regular />} disabled={pending}>
                Log
              </Button>
            </form>
          </Surface>
        )}

        <Surface title="This week">
          {byDay.length === 0 ? (
            <EmptyState>No cash movement logged this week.</EmptyState>
          ) : (
            byDay.map(([day, list]) => (
              <div key={day}>
                <div className={s.day}>
                  <Text size={200} weight="semibold">
                    {formatDay(day)}
                  </Text>
                  <Text size={200} className={`num ${s.muted}`}>
                    {formatAmount(list.filter(isSpending).reduce((a, t) => a - t.amount, 0), cur)} spent
                  </Text>
                </div>
                {list.map((t) => (
                  <div key={t.id} className={s.tx}>
                    <span className={s.grow}>
                      <Text>{t.description || TX_KIND_LABEL[t.kind]}</Text>
                      {(t.categoryId || t.kind !== "expense") && (
                        <Text size={200} className={s.muted}>
                          {[categoryLabel(pocket.categories, t.categoryId), t.kind !== "expense" ? TX_KIND_LABEL[t.kind] : null].filter(Boolean).join(" · ")}
                        </Text>
                      )}
                    </span>
                    <Amount value={t.amount} currency={cur} sign />
                    {pocket.canEdit && (
                      <Tooltip content="Delete" relationship="label">
                        <Button
                          appearance="subtle"
                          size="small"
                          icon={<Delete20Regular />}
                          onClick={() => confirm("Delete this entry?") && run(() => deleteTransaction(pocket.id, t.id), "Deleted")}
                        />
                      </Tooltip>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
        </Surface>
      </div>

      <div className={s.col}>
        <Surface title={`Last ${weeks} weeks`}>
          <div className={s.chart} role="img" aria-label={`Weekly cash spending for the last ${weeks} weeks${limit != null ? `, limit ${formatAmount(limit, cur)}` : ""}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} stroke={colors.grid} />
                <XAxis dataKey="label" tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis
                  domain={[0, (dataMax: number) => Math.ceil(Math.max(dataMax, limit ?? 0) * 1.1)]}
                  tick={{ fill: colors.axis, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v: number) => (v >= 1_000_000 ? `${v / 1_000_000}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <ChartTooltip
                  cursor={{ fill: colors.grid, opacity: 0.4 }}
                  formatter={(v) => [formatAmount(Number(v), cur), "Spent"]}
                  labelFormatter={(_, p) => (p?.[0] ? `Week of ${formatShortDate((p[0].payload as { week: string }).week)}` : "")}
                />
                {limit != null && <ReferenceLine y={limit} stroke={colors.limit} strokeDasharray="4 4" label={{ value: "limit", position: "insideTopRight", fill: colors.axis, fontSize: 11 }} />}
                <Bar dataKey="spent" radius={[3, 3, 0, 0]} maxBarSize={28}>
                  {weekly.map((w) => (
                    <Cell key={w.week} fill={limit != null && w.spent > limit ? colors.over : w.week === thisWeek ? colors.brand : colors.brandSoft} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
            <Text size={200} className={s.muted}>
              Average week (weeks with spending): <span className="num">{formatAmount(avg, cur)}</span>
            </Text>
            {limit != null && pastWeeks.length > 0 && (
              <Text size={200} className={s.muted}>
                Within the limit {weekly.slice(0, -1).filter((w) => w.spent <= limit).length} of {weeks - 1} past weeks. Red bars went over.
              </Text>
            )}
          </div>
        </Surface>
      </div>

      {counting && (
        <FormDialog
          open
          onOpenChange={setCounting}
          title={`Count ${platform.name}`}
          submitLabel="Save count"
          success="Cash counted"
          onSubmit={(fd) => reconcilePlatform(pocket.id, platform.id, fd)}
        >
          <Text>
            The app expects <strong className="num">{formatAmount(platform.balance, cur)}</strong>. Count the notes and coins you hold and enter the total. If it&apos;s
            less, the gap is logged as untracked spending for this week.
          </Text>
          <AmountField name="counted" label="Cash I hold now" currency={cur} />
          <DateField defaultValue={today} />
          <Field label="Note">
            <Input name="note" placeholder="Optional" />
          </Field>
        </FormDialog>
      )}
      {limitOpen && (
        <FormDialog
          open
          onOpenChange={setLimitOpen}
          title="Weekly cash limit"
          submitLabel="Save limit"
          success="Limit saved"
          onSubmit={(fd) => setWeeklyLimit(pocket.id, platform.id, fd)}
        >
          <AmountField
            name="weeklyLimit"
            label="Spend at most, per week"
            currency={cur}
            defaultValue={limit ?? (avg ? Math.round(avg) : undefined)}
            required={false}
            hint={avg ? `You spent ${formatAmount(avg, cur)} a week on average lately. Leave empty to remove the limit.` : "Leave empty to remove the limit."}
          />
        </FormDialog>
      )}
    </div>
  );
}
