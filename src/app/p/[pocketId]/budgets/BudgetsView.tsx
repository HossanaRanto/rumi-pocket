"use client";

import { Button, Field, Input, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { Add20Regular, ChevronRight20Regular } from "@fluentui/react-icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBudget } from "@/app/actions/pocket";
import { Meter, meterStatus } from "@/components/Meter";
import { MonthPicker } from "@/components/MonthPicker";
import { Amount, EmptyState, FormDialog, PageHeader, PlatformSelect, Surface } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatMonth } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { BudgetSummary } from "@/lib/budgets";
import type { DebtDue } from "@/lib/debtDues";
import { formatShortDate } from "@/lib/dates";

const useStyles = makeStyles({
  toolbar: { marginBottom: "16px" },
  list: { display: "grid", gap: "12px" },
  card: {
    display: "grid",
    gridTemplateColumns: "1fr auto",
    alignItems: "center",
    gap: "12px 24px",
    width: "100%",
    padding: "16px 20px",
    border: "none",
    textAlign: "left",
    font: "inherit",
    color: "inherit",
    cursor: "pointer",
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "2px" },
  },
  head: { display: "flex", alignItems: "center", gap: "10px" },
  dot: { width: "10px", height: "10px", borderRadius: "50%" },
  figures: { display: "flex", flexWrap: "wrap", gap: "4px 20px", color: tokens.colorNeutralForeground3 },
  body: { display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 },
  over: { color: tokens.colorPaletteRedForeground1 },
  muted: { color: tokens.colorNeutralForeground3 },
  orphans: { marginTop: "16px" },
  orphanRow: { display: "flex", alignItems: "center", gap: "12px", minHeight: "40px", flexWrap: "wrap" },
  grow: { flex: 1, minWidth: 0 },
});

export function BudgetsView({
  pocket,
  month,
  budgets,
  previous,
  dues,
  isCurrentMonth,
}: {
  pocket: PocketContext;
  month: string;
  budgets: BudgetSummary[];
  previous: BudgetSummary[];
  dues: DebtDue[];
  isCurrentMonth: boolean;
}) {
  const s = useStyles();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [platformId, setPlatformId] = useState("");
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const used = new Set(budgets.map((b) => b.platformId));
  const free = pocket.platforms.filter((p) => !p.archived && !used.has(p.id));
  const selected = platformId || free[0]?.id || "";
  // Debt payments due this month, per platform; those without a budget are listed apart.
  const duesFor = (platformId: string) => dues.filter((d) => d.platformId === platformId);
  const orphanDues = dues.filter((d) => d.status !== "paid" && (!d.platformId || !used.has(d.platformId)));
  const prevForPlatform = previous.find((b) => b.platformId === selected);

  return (
    <>
      <PageHeader
        title="Budgets"
        description="Plan each month's expenses per platform, then record what you really paid. A line can be paid in several parts or split into sub-expenses."
        actions={
          pocket.canEdit &&
          free.length > 0 && (
            <Button appearance="primary" icon={<Add20Regular />} onClick={() => setOpen(true)}>
              New budget
            </Button>
          )
        }
      />
      <div className={s.toolbar}>
        <MonthPicker month={month} />
      </div>

      {budgets.length === 0 ? (
        <Surface>
          <EmptyState
            action={
              pocket.canEdit && free.length > 0 ? (
                <Button icon={<Add20Regular />} onClick={() => setOpen(true)}>
                  Plan {formatMonth(month)}
                </Button>
              ) : undefined
            }
          >
            {pocket.platforms.length === 0 ? "Add a platform first: a budget is paid from one platform." : `No budget for ${formatMonth(month)} yet.`}
          </EmptyState>
        </Surface>
      ) : (
        <div className={s.list}>
          {budgets.map((b) => {
            const p = byId.get(b.platformId);
            const cur = p?.currency ?? pocket.baseCurrency;
            const bd = duesFor(b.platformId);
            const debtPlanned = bd.reduce((a, d) => a + d.amount, 0);
            const debtPaid = bd.reduce((a, d) => a + d.paid, 0);
            const debtLeft = bd.reduce((a, d) => a + Math.max(d.amount - d.paid, 0), 0);
            const planned = b.planned + debtPlanned;
            const actual = b.actual + debtPaid;
            const status = meterStatus(actual, planned);
            const left = b.left + debtLeft;
            const over = actual - planned;
            return (
              <button key={b.id} className={mergeClasses("rp-glass rp-glass-link rp-rise", s.card)} onClick={() => router.push(`/p/${pocket.id}/budgets/${b.id}`)}>
                <div className={s.body}>
                  <div className={s.head}>
                    <span className={s.dot} style={{ backgroundColor: p?.color }} aria-hidden />
                    <Text weight="semibold" size={400}>
                      {p?.name ?? "Platform"}
                    </Text>
                    <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                      {b.itemCount} line{b.itemCount === 1 ? "" : "s"}
                      {bd.length ? ` · ${bd.length} debt payment${bd.length === 1 ? "" : "s"}` : ""}
                    </Text>
                  </div>
                  <Meter used={actual} limit={planned} label={`${p?.name} budget used`} />
                  <div className={s.figures}>
                    <Text size={200}>
                      Spent <Amount value={actual} currency={cur} size={200} weight="semibold" /> of{" "}
                      <Amount value={planned} currency={cur} size={200} />
                    </Text>
                    <Text size={200} className={status === "over" ? s.over : undefined}>
                      {formatAmount(left, cur)} left to pay{over > 0 ? ` · ${formatAmount(over, cur)} over plan` : ""}
                    </Text>
                    {p && (
                      <Text size={200}>
                        Holds <span className="num">{formatAmount(p.balance, p.currency)}</span>
                        {isCurrentMonth && left > 0 && (
                          <>
                            {" "}
                            · <span className={p.balance - left < 0 ? s.over : undefined}>
                              <span className="num">{formatAmount(p.balance - left, p.currency)}</span> after planned payments
                            </span>
                          </>
                        )}
                      </Text>
                    )}
                  </div>
                </div>
                <ChevronRight20Regular />
              </button>
            );
          })}
        </div>
      )}

      {orphanDues.length > 0 && (
        <Surface title="Debt payments outside a budget" className={s.orphans}>
          <Text size={200} className={s.muted} block>
            Due in {formatMonth(month)}, but their platform has no budget this month (or none is set on the debt).
          </Text>
          {orphanDues.map((d) => {
            const p = d.platformId ? byId.get(d.platformId) : null;
            return (
              <div key={`${d.debtId}-${d.date}`} className={s.orphanRow}>
                <Text size={200} className={mergeClasses("num", s.muted)} style={{ width: 64 }}>
                  {formatShortDate(d.date)}
                </Text>
                <Text className={s.grow}>
                  Repay {d.counterparty}
                  <Text size={200} className={s.muted}>
                    {" "}
                    · {p ? p.name : "no platform set"}
                  </Text>
                </Text>
                <Amount value={Math.max(d.amount - d.paid, 0)} currency={d.currency} weight="semibold" />
                <Button size="small" appearance="subtle" onClick={() => router.push(`/p/${pocket.id}/debts?pay=${d.debtId}`)}>
                  Pay
                </Button>
              </div>
            );
          })}
        </Surface>
      )}

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`Budget for ${formatMonth(month)}`}
        submitLabel="Create budget"
        success="Budget created"
        onSubmit={async (fd) => {
          const r = await createBudget(pocket.id, fd);
          if (r.ok && r.data) router.push(`/p/${pocket.id}/budgets/${r.data}`);
          return r;
        }}
      >
        <input type="hidden" name="month" value={month.slice(0, 7)} />
        <PlatformSelect platforms={free} label="Paid from" defaultValue={selected} onChange={setPlatformId} />
        {prevForPlatform ? (
          <Field label="Start from">
            <Select name="copyFrom" defaultValue={prevForPlatform.id}>
              <option value={prevForPlatform.id}>
                Last month&apos;s plan ({prevForPlatform.itemCount} lines, {formatAmount(prevForPlatform.planned, byId.get(selected)?.currency ?? "")})
              </option>
              <option value="">An empty budget</option>
            </Select>
          </Field>
        ) : null}
        <Field label="Note">
          <Input name="note" placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
