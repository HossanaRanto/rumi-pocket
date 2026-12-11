"use client";

import { ClientTabList } from "@/components/ClientTabList";
import { Button, Link, makeStyles, mergeClasses, Tab, Text, tokens, Tooltip } from "@fluentui/react-components";
import { Add20Regular, ArrowSwap20Regular, ChevronLeft20Regular, ChevronRight20Regular } from "@fluentui/react-icons";
import NextLink from "next/link";
import { HelloBanner } from "@/components/HelloBanner";
import { usePathname, useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "@/components/chartColors";
import { Meter, meterStatus } from "@/components/Meter";
import { TransactionDialog } from "@/components/TransactionDialog";
import { Amount, categoryLabel, EmptyState, Surface } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { addDays, addMonths, formatDate, formatLongDay, formatMonth, formatMonthShort, formatShortDate, formatWeek, parseISO } from "@/lib/dates";
import { formatAmount, toBase } from "@/lib/money";
import type { BudgetSummary } from "@/lib/budgets";
import { TransferDialog } from "./transfers/TransferDialog";

export type Period = "week" | "month" | "year";

export type DashboardData = {
  period: Period;
  anchor: string;
  today: string;
  from: string;
  to: string;
  income: number;
  spending: number;
  prevIncome: number;
  prevSpending: number;
  series: { key: string; income: number; spending: number }[];
  byCategory: { id: string; amount: number }[];
  topExpenses: { id: string; description: string | null; occurredOn: string; amount: number; categoryId: string | null; platformId: string | null }[];
  budgets: BudgetSummary[];
  budgetMonth: string;
  expected: { id: string; title: string; payer: string | null; amount: number; expectedOn: string; platformId: string }[];
  debts: { id: string; direction: "borrowed" | "lent"; counterparty: string; currency: string; dueOn: string | null; remaining: number }[];
  cash: { id: string; name: string; currency: string; limit: number | null; spent: number; balance: number }[];
  txCount: number;
};

const useStyles = makeStyles({
  header: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px 24px", padding: "20px 0 16px" },
  periodBar: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" },
  nav: { display: "inline-flex", alignItems: "center", gap: "2px" },
  navLabel: { minWidth: "150px", textAlign: "center" },
  actions: { display: "flex", gap: "8px", flexWrap: "wrap" },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
    gap: "16px",
    "@media (max-width: 1080px)": { gridTemplateColumns: "repeat(6, minmax(0, 1fr))" },
    "@media (max-width: 680px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
  span8: { gridColumn: "span 8", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  span4: { gridColumn: "span 4", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  span6: { gridColumn: "span 6", "@media (max-width: 680px)": { gridColumn: "auto" } },
  muted: { color: tokens.colorNeutralForeground3 },
  // Where the money is
  worthTop: { display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 16px" },
  stack: {
    display: "flex",
    height: "14px",
    margin: "14px 0 16px",
    borderRadius: tokens.borderRadiusMedium,
    overflow: "hidden",
    gap: "2px",
    backgroundColor: tokens.colorNeutralBackground3,
  },
  legend: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "10px 24px" },
  legendItem: { display: "grid", gridTemplateColumns: "10px minmax(0, 1fr) auto", alignItems: "baseline", gap: "8px" },
  dot: { width: "10px", height: "10px", borderRadius: "3px", alignSelf: "center" },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  // Summary
  figures: { display: "flex", flexDirection: "column", gap: "14px" },
  figure: { display: "flex", flexDirection: "column", gap: "2px" },
  delta: { fontSize: tokens.fontSizeBase200 },
  good: { color: tokens.colorPaletteGreenForeground1 },
  bad: { color: tokens.colorPaletteRedForeground1 },
  chart: { height: "260px", marginLeft: "-12px" },
  // Lists
  catRow: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "4px 12px", padding: "6px 0" },
  catBar: { gridColumn: "1 / -1", height: "6px", borderRadius: tokens.borderRadiusCircular, backgroundColor: tokens.colorNeutralBackground4, overflow: "hidden" },
  catFill: { height: "100%", borderRadius: tokens.borderRadiusCircular },
  listRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "2px 12px",
    padding: "8px 0",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    ":last-child": { borderBottom: "none" },
  },
  budgetRow: { display: "flex", flexDirection: "column", gap: "6px", padding: "8px 0" },
  budgetHead: { display: "flex", justifyContent: "space-between", gap: "8px" },
  late: { color: tokens.colorPaletteRedForeground1 },
});

function shiftAnchor(period: Period, anchor: string, n: number) {
  if (period === "week") return addDays(anchor, 7 * n);
  if (period === "year") return `${Number(anchor.slice(0, 4)) + n}${anchor.slice(4)}`;
  return addMonths(anchor, n);
}

function periodLabel(d: DashboardData) {
  if (d.period === "week") return formatWeek(d.from);
  if (d.period === "year") return d.from.slice(0, 4);
  return formatMonth(d.from);
}

function Delta({ now, prev, goodWhenUp, label }: { now: number; prev: number; goodWhenUp: boolean; label: string }) {
  const s = useStyles();
  if (prev === 0) return <Text className={mergeClasses(s.delta, s.muted)}>no data for {label}</Text>;
  const pct = ((now - prev) / Math.abs(prev)) * 100;
  const up = pct >= 0;
  const good = up === goodWhenUp;
  return (
    <Text className={mergeClasses(s.delta, Math.abs(pct) < 1 ? s.muted : good ? s.good : s.bad)}>
      {up ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}% vs {label}
    </Text>
  );
}

export function DashboardView({ pocket, data, userName }: { pocket: PocketContext; data: DashboardData; userName: string }) {
  const s = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const colors = useChartColors();
  const B = pocket.baseCurrency;
  const byPlatform = new Map(pocket.platforms.map((p) => [p.id, p]));
  const base = `/p/${pocket.id}`;

  const go = (period: Period, anchor: string) => router.push(`${pathname}?period=${period}&date=${anchor}`);
  const isCurrent = data.today >= data.from && data.today <= data.to;
  const prevLabel = data.period === "week" ? "last week" : data.period === "year" ? "last year" : "last month";

  // Where the money is
  const active = pocket.platforms.filter((p) => !p.archived);
  const worth = active.map((p) => ({ p, v: toBase(p.balance, p.currency, B, pocket.rates) }));
  const total = worth.reduce((a, w) => a + (w.v ?? 0), 0);
  const positive = worth.filter((w) => (w.v ?? 0) > 0);
  const positiveTotal = positive.reduce((a, w) => a + (w.v ?? 0), 0);
  const noRate = [...new Set(worth.filter((w) => w.v == null).map((w) => w.p.currency))];

  const saved = data.income - data.spending;
  const prevSaved = data.prevIncome - data.prevSpending;

  const chartData = data.series.map((b) => ({
    ...b,
    label: data.period === "year" ? formatMonthShort(b.key) : data.period === "week" ? formatShortDate(b.key) : String(parseISO(b.key).getUTCDate()),
  }));

  const catName = (id: string) =>
    id === "__fees" ? "Transfer fees" : id === "__untracked" ? "Untracked (counted)" : id === "__none" ? "No category" : pocket.categories.find((c) => c.id === id)?.name ?? "Category";
  const catColor = (id: string, i: number) => pocket.categories.find((c) => c.id === id)?.color ?? colors.series[i % colors.series.length];
  const maxCat = data.byCategory[0]?.amount ?? 0;

  const yFmt = (v: number) => (Math.abs(v) >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(v));

  return (
    <>
      <HelloBanner name={userName} subtitle={`Here's where your money stands on ${formatLongDay(data.today)}.`} />
      <div className={s.header}>
        <div className={s.periodBar}>
          <ClientTabList size="small" selectedValue={data.period} onTabSelect={(_, d) => go(d.value as Period, data.anchor)} aria-label="Report period">
            <Tab value="week">Week</Tab>
            <Tab value="month">Month</Tab>
            <Tab value="year">Year</Tab>
          </ClientTabList>
          <div className={s.nav}>
            <Tooltip content={`Previous ${data.period}`} relationship="label">
              <Button appearance="subtle" icon={<ChevronLeft20Regular />} onClick={() => go(data.period, shiftAnchor(data.period, data.anchor, -1))} />
            </Tooltip>
            <Text as="h2" weight="semibold" size={500} className={s.navLabel} style={{ margin: 0 }}>
              {periodLabel(data)}
            </Text>
            <Tooltip content={`Next ${data.period}`} relationship="label">
              <Button appearance="subtle" icon={<ChevronRight20Regular />} onClick={() => go(data.period, shiftAnchor(data.period, data.anchor, 1))} />
            </Tooltip>
            {!isCurrent && (
              <Button appearance="transparent" size="small" onClick={() => go(data.period, data.today)}>
                Today
              </Button>
            )}
          </div>
        </div>
        {pocket.canEdit && active.length > 0 && (
          <div className={s.actions}>
            <TransactionDialog
              pocketId={pocket.id}
              platforms={pocket.platforms}
              categories={pocket.categories}
              trigger={
                <Button appearance="primary" icon={<Add20Regular />}>
                  Add transaction
                </Button>
              }
            />
            {active.length >= 2 && <TransferDialog pocketId={pocket.id} platforms={pocket.platforms} trigger={<Button icon={<ArrowSwap20Regular />}>Transfer</Button>} />}
          </div>
        )}
      </div>

      {active.length === 0 ? (
        <Surface>
          <EmptyState
            action={
              <Button appearance="primary" onClick={() => router.push(`${base}/platforms`)}>
                Add your platforms
              </Button>
            }
          >
            Start by adding where your money is today: cash, MVola, Payoneer, your bank account. Everything else builds on that.
          </EmptyState>
        </Surface>
      ) : (
        <div className={s.grid}>
          {/* Where the money is: the pocket's one signature view */}
          <Surface className={s.span8}>
            <div className={s.worthTop}>
              <Text size={300} className={s.muted}>
                You have today
              </Text>
              <Link as="a" href={`${base}/platforms`} onClick={(e) => (e.preventDefault(), router.push(`${base}/platforms`))}>
                {active.length} platforms
              </Link>
            </div>
            <Amount value={total} currency={B} size={900} weight="semibold" />
            <div className={s.stack} role="img" aria-label="Share of money per platform">
              {positive.map((w) => (
                <Tooltip key={w.p.id} content={`${w.p.name}: ${formatAmount(w.v ?? 0, B)}`} relationship="description">
                  <div style={{ flexGrow: (w.v ?? 0) / positiveTotal, backgroundColor: w.p.color, minWidth: 4 }} />
                </Tooltip>
              ))}
            </div>
            <div className={s.legend}>
              {worth
                .slice()
                .sort((a, b) => (b.v ?? 0) - (a.v ?? 0))
                .map(({ p, v }) => (
                  <div key={p.id} className={s.legendItem}>
                    <span className={s.dot} style={{ backgroundColor: p.color }} aria-hidden />
                    <Text className={s.ellipsis}>{p.name}</Text>
                    <span style={{ textAlign: "right" }}>
                      <Amount value={p.balance} currency={p.currency} weight="semibold" />
                      {p.currency !== B && (
                        <Text size={200} className={s.muted} block>
                          {v == null ? "no rate" : `≈ ${formatAmount(v, B)}`}
                        </Text>
                      )}
                    </span>
                  </div>
                ))}
            </div>
            {noRate.length > 0 && (
              <Text size={200} className={s.muted} block style={{ marginTop: 12 }}>
                {noRate.join(", ")} not counted in the total.{" "}
                <NextLink href={`${base}/settings`}>Set exchange rates</NextLink>
              </Text>
            )}
          </Surface>

          <Surface className={s.span4} title={data.period === "week" ? "This week" : data.period === "year" ? "This year" : "This month"}>
            <div className={s.figures}>
              <div className={s.figure}>
                <Text size={200} className={s.muted}>
                  Income
                </Text>
                <Amount value={data.income} currency={B} size={600} weight="semibold" />
                <Delta now={data.income} prev={data.prevIncome} goodWhenUp label={prevLabel} />
              </div>
              <div className={s.figure}>
                <Text size={200} className={s.muted}>
                  Spending
                </Text>
                <Amount value={data.spending} currency={B} size={600} weight="semibold" />
                <Delta now={data.spending} prev={data.prevSpending} goodWhenUp={false} label={prevLabel} />
              </div>
              <div className={s.figure}>
                <Text size={200} className={s.muted}>
                  {saved >= 0 ? "Kept" : "Overspent"}
                </Text>
                <Text size={600} weight="semibold" className={mergeClasses("num", saved < 0 && s.bad)}>
                  {formatAmount(Math.abs(saved), B)}
                </Text>
                <Text className={mergeClasses(s.delta, s.muted)}>
                  {data.income > 0 ? `${Math.round((saved / data.income) * 100)}% of income` : "no income recorded"}
                  {prevSaved !== 0 ? ` · ${formatAmount(prevSaved, B, { sign: true })} ${prevLabel}` : ""}
                </Text>
              </div>
            </div>
          </Surface>

          <Surface className={s.span8} title="Income and spending">
            {data.txCount === 0 ? (
              <EmptyState>Nothing recorded for {periodLabel(data)}.</EmptyState>
            ) : (
              <div className={s.chart} role="img" aria-label={`Income and spending per ${data.period === "year" ? "month" : "day"}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barGap={2}>
                    <CartesianGrid vertical={false} stroke={colors.grid} />
                    <XAxis dataKey="label" tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />
                    <YAxis tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} width={52} tickFormatter={yFmt} />
                    <ChartTooltip
                      cursor={{ fill: colors.grid, opacity: 0.4 }}
                      formatter={(v, name) => [formatAmount(Number(v), B), name === "income" ? "Income" : "Spending"]}
                      labelFormatter={(_, p) => {
                        const k = (p?.[0]?.payload as { key?: string } | undefined)?.key;
                        return k ? (data.period === "year" ? formatMonth(k) : formatDate(k)) : "";
                      }}
                    />
                    <Bar dataKey="income" fill={colors.income} radius={[3, 3, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="spending" fill={colors.spend} radius={[3, 3, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
              <Text size={200} className={s.muted}>
                <span className={s.dot} style={{ display: "inline-block", backgroundColor: colors.income, marginRight: 6 }} />
                Income
              </Text>
              <Text size={200} className={s.muted}>
                <span className={s.dot} style={{ display: "inline-block", backgroundColor: colors.spend, marginRight: 6 }} />
                Spending
              </Text>
            </div>
          </Surface>

          <Surface className={s.span4} title="Spending by category">
            {data.byCategory.length === 0 ? (
              <EmptyState>No spending in this period.</EmptyState>
            ) : (
              data.byCategory.slice(0, 8).map((c, i) => (
                <div key={c.id} className={s.catRow}>
                  <Text className={s.ellipsis}>{catName(c.id)}</Text>
                  <Text className="num">
                    {formatAmount(c.amount, B)}
                    <span className={s.muted}> · {data.spending ? Math.round((c.amount / data.spending) * 100) : 0}%</span>
                  </Text>
                  <div className={s.catBar}>
                    <div className={s.catFill} style={{ width: `${maxCat ? (c.amount / maxCat) * 100 : 0}%`, backgroundColor: catColor(c.id, i) }} />
                  </div>
                </div>
              ))
            )}
          </Surface>

          <Surface
            className={s.span6}
            title={`Budgets · ${formatMonth(data.budgetMonth)}`}
            action={<NextLink href={`${base}/budgets?month=${data.budgetMonth.slice(0, 7)}`}>Open</NextLink>}
          >
            {data.budgets.length === 0 ? (
              <EmptyState>No budget planned for this month.</EmptyState>
            ) : (
              data.budgets.map((b) => {
                const p = byPlatform.get(b.platformId);
                const cur = p?.currency ?? B;
                const st = meterStatus(b.actual, b.planned);
                return (
                  <NextLink key={b.id} href={`${base}/budgets/${b.id}`} style={{ textDecoration: "none" }}>
                    <div className={s.budgetRow}>
                      <div className={s.budgetHead}>
                        <Text weight="semibold">{p?.name}</Text>
                        <Text className={mergeClasses("num", st === "over" && s.bad)}>
                          {formatAmount(b.actual, cur)} <span className={s.muted}>/ {formatAmount(b.planned, cur)}</span>
                        </Text>
                      </div>
                      <Meter used={b.actual} limit={b.planned} thin label={`${p?.name} budget`} />
                    </div>
                  </NextLink>
                );
              })
            )}
          </Surface>

          <Surface className={s.span6} title="Cash this week" action={<NextLink href={`${base}/cash`}>Open</NextLink>}>
            {data.cash.length === 0 ? (
              <EmptyState>Add cash as a platform to track a weekly limit.</EmptyState>
            ) : (
              data.cash.map((c) => (
                <div key={c.id} className={s.budgetRow}>
                  <div className={s.budgetHead}>
                    <Text weight="semibold">{c.name}</Text>
                    <Text className={mergeClasses("num", c.limit != null && c.spent > c.limit && s.bad)}>
                      {formatAmount(c.spent, c.currency)}
                      {c.limit != null && <span className={s.muted}> / {formatAmount(c.limit, c.currency)}</span>}
                    </Text>
                  </div>
                  {c.limit != null ? (
                    <>
                      <Meter used={c.spent} limit={c.limit} thin label={`${c.name} weekly limit`} />
                      <Text size={200} className={s.muted}>
                        {c.spent <= c.limit ? `${formatAmount(c.limit - c.spent, c.currency)} left this week` : `${formatAmount(c.spent - c.limit, c.currency)} over the limit`}
                        {" · "}
                        {formatAmount(c.balance, c.currency)} on hand
                      </Text>
                    </>
                  ) : (
                    <Text size={200} className={s.muted}>
                      No weekly limit set · {formatAmount(c.balance, c.currency)} on hand
                    </Text>
                  )}
                </div>
              ))
            )}
          </Surface>

          <Surface className={s.span4} title="Coming in" action={<NextLink href={`${base}/expected`}>All</NextLink>}>
            {data.expected.length === 0 ? (
              <EmptyState>Nothing expected in the next 30 days.</EmptyState>
            ) : (
              data.expected.map((e) => {
                const p = byPlatform.get(e.platformId);
                return (
                  <div key={e.id} className={s.listRow}>
                    <span style={{ minWidth: 0 }}>
                      <Text weight="semibold" block className={s.ellipsis}>
                        {e.title}
                      </Text>
                      <Text size={200} className={e.expectedOn < data.today ? s.late : s.muted}>
                        {e.expectedOn < data.today ? "late · " : ""}
                        {formatShortDate(e.expectedOn)} · {p?.name}
                      </Text>
                    </span>
                    <Amount value={e.amount} currency={p?.currency ?? B} />
                  </div>
                );
              })
            )}
          </Surface>

          <Surface className={s.span4} title="Debts" action={<NextLink href={`${base}/debts`}>All</NextLink>}>
            {data.debts.length === 0 ? (
              <EmptyState>No open debts.</EmptyState>
            ) : (
              data.debts
                .slice()
                .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))
                .slice(0, 5)
                .map((d) => (
                  <div key={d.id} className={s.listRow}>
                    <span style={{ minWidth: 0 }}>
                      <Text weight="semibold" block className={s.ellipsis}>
                        {d.direction === "borrowed" ? `You owe ${d.counterparty}` : `${d.counterparty} owes you`}
                      </Text>
                      <Text size={200} className={d.dueOn && d.dueOn < data.today ? s.late : s.muted}>
                        {d.dueOn ? `${d.dueOn < data.today ? "overdue · " : "due "}${formatShortDate(d.dueOn)}` : "no due date"}
                      </Text>
                    </span>
                    <Amount value={Math.max(d.remaining, 0)} currency={d.currency} />
                  </div>
                ))
            )}
          </Surface>

          <Surface className={s.span4} title="Biggest expenses">
            {data.topExpenses.length === 0 ? (
              <EmptyState>No spending in this period.</EmptyState>
            ) : (
              data.topExpenses.map((t) => (
                <div key={t.id} className={s.listRow}>
                  <span style={{ minWidth: 0 }}>
                    <Text weight="semibold" block className={s.ellipsis}>
                      {t.description || categoryLabel(pocket.categories, t.categoryId) || "Expense"}
                    </Text>
                    <Text size={200} className={s.muted}>
                      {formatShortDate(t.occurredOn)}
                      {t.platformId ? ` · ${byPlatform.get(t.platformId)?.name}` : ""}
                    </Text>
                  </span>
                  <Amount value={t.amount} currency={B} />
                </div>
              ))
            )}
          </Surface>
        </div>
      )}
    </>
  );
}
