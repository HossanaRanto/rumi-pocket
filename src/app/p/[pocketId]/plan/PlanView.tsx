"use client";

import { Badge, Button, Field, Input, makeStyles, MessageBar, MessageBarBody, MessageBarTitle, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { ArrowRight16Regular, Settings20Regular } from "@fluentui/react-icons";
import NextLink from "next/link";
import { Area, ComposedChart, CartesianGrid, Line, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { savePlanSettings } from "@/app/actions/pocket";
import { useChartColors } from "@/components/chartColors";
import { Meter } from "@/components/Meter";
import { AmountField, FormDialog, FormGrid, PageHeader, Surface } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatDay, formatLongDay, formatShortDate, parseISO } from "@/lib/dates";
import { decimalsFor, formatAmount } from "@/lib/money";
import type { PlanEvent, PlanResult, PlanSettings } from "@/lib/plan";
import type { Platform } from "@/lib/types";
import { TransferDialog } from "../transfers/TransferDialog";

export type BudgetLine = { id: string; name: string; platform: string; remaining: number; dated: boolean; budgetId: string };

const useStyles = makeStyles({
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
    gap: "16px",
    "@media (max-width: 1080px)": { gridTemplateColumns: "repeat(6, minmax(0, 1fr))" },
    "@media (max-width: 680px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
  span12: { gridColumn: "1 / -1" },
  span8: { gridColumn: "span 8", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  span4: { gridColumn: "span 4", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  span7: { gridColumn: "span 7", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  span5: { gridColumn: "span 5", "@media (max-width: 1080px)": { gridColumn: "span 6" }, "@media (max-width: 680px)": { gridColumn: "auto" } },
  muted: { color: tokens.colorNeutralForeground3 },
  stack: { display: "flex", flexDirection: "column", gap: "16px", marginBottom: "16px" },
  big: { fontSize: "44px", lineHeight: 1.05, fontWeight: 700, letterSpacing: "-0.03em", margin: "4px 0 6px" },
  safe: {
    backgroundImage: "linear-gradient(120deg, #0e8fa3 0%, #2460e8 55%, #6d4fe0 100%)",
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    color: "transparent",
  },
  moves: { display: "flex", flexDirection: "column", gap: "8px", marginTop: "18px" },
  move: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto auto",
    alignItems: "center",
    gap: "12px",
    padding: "10px 12px 10px 14px",
    borderRadius: "16px",
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    border: "1px solid rgba(36, 96, 232, 0.08)",
    "@media (max-width: 520px)": { gridTemplateColumns: "auto minmax(0, 1fr) auto", rowGap: "8px" },
  },
  moveBtn: { "@media (max-width: 520px)": { gridColumn: "1 / -1" } },
  dot: { width: "10px", height: "10px", borderRadius: "50%" },
  moveText: { display: "flex", flexDirection: "column", minWidth: 0 },
  goalTop: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px", marginBottom: "10px" },
  kv: { display: "flex", justifyContent: "space-between", gap: "12px", padding: "6px 0" },
  chart: { height: "280px", marginTop: "4px" },
  legend: { display: "flex", flexWrap: "wrap", gap: "6px 20px", marginTop: "10px" },
  key: { display: "inline-flex", alignItems: "center", gap: "8px", color: tokens.colorNeutralForeground3, fontSize: "13px" },
  keyLine: { width: "18px", height: "3px", borderRadius: "2px" },
  list: { listStyle: "none", margin: 0, padding: 0 },
  row: {
    display: "grid",
    gridTemplateColumns: "88px minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "12px",
    padding: "10px 0",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    ":last-child": { borderBottom: "none" },
  },
  rowText: { display: "flex", flexDirection: "column", minWidth: 0 },
  in: { color: tokens.colorPaletteGreenForeground1 },
  arrival: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    padding: "12px 14px",
    borderRadius: "16px",
    backgroundImage: "linear-gradient(120deg, rgba(20, 184, 196, 0.1), rgba(36, 96, 232, 0.08))",
    marginBottom: "8px",
  },
  tip: {
    padding: "10px 12px",
    borderRadius: "12px",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    boxShadow: "0 12px 30px -12px rgba(20, 40, 90, 0.3)",
    border: "1px solid rgba(36, 96, 232, 0.1)",
    fontSize: "13px",
    maxWidth: "260px",
  },
});

function fromBase(v: number, currency: string, base: string, rates: Record<string, number>) {
  if (currency === base) return v;
  const r = rates[currency];
  if (!r) return undefined;
  const d = decimalsFor(currency);
  return Math.floor((v / r) * 10 ** d) / 10 ** d;
}

export function PlanView({
  pocket,
  plan,
  settings,
  budgetLines,
  late,
  dailySpending,
  spreadSpending,
  incomeThisMonth,
  savingsBalance,
  investBalance,
  missingRates,
  avgMonthlySpending,
}: {
  pocket: PocketContext;
  plan: PlanResult;
  settings: PlanSettings;
  budgetLines: BudgetLine[];
  late: { label: string; amount: number; date: string }[];
  dailySpending: number;
  spreadSpending: number;
  incomeThisMonth: number;
  savingsBalance: number;
  investBalance: number;
  missingRates: string[];
  avgMonthlySpending: number;
}) {
  const s = useStyles();
  const colors = useChartColors();
  const B = pocket.baseCurrency;
  const fmt = (v: number, opts?: { sign?: boolean }) => formatAmount(v, B, opts);
  const base = `/p/${pocket.id}`;
  const active = pocket.platforms.filter((p) => !p.archived);
  const savingsPlatform = active.find((p) => p.purpose === "savings");
  const investPlatform = active.find((p) => p.purpose === "investment");
  const balanceInBase = (p: Platform) => (p.currency === B ? p.balance : p.balance * (pocket.rates[p.currency] ?? 0));
  const spendingPlatforms = active.filter((p) => p.purpose === "spending").sort((a, b) => balanceInBase(b) - balanceInBase(a));
  // Take the money from an everyday platform in the same currency when one has enough, to avoid a conversion.
  const sourceFor = (target: Platform | undefined, amountBase: number) =>
    spendingPlatforms.find((p) => target && p.currency === target.currency && balanceInBase(p) >= amountBase) ?? spendingPlatforms[0];
  const endLabel = formatShortDate(plan.monthEnd);

  // Without an investment platform, the investing share goes to savings.
  const toSavings = plan.split.emergency + plan.split.savings + (investPlatform ? 0 : plan.split.investment);
  const toInvest = investPlatform ? plan.split.investment : 0;

  const moves = [
    plan.split.emergency > 0 && {
      key: "emergency",
      label: "Emergency fund",
      hint: `Until it covers ${settings.emergencyMonths} months of spending`,
      color: colors.income,
      amount: plan.split.emergency,
      target: savingsPlatform,
    },
    toSavings - plan.split.emergency > 0 && {
      key: "savings",
      label: "Savings",
      hint: investPlatform ? "For goals and bigger purchases" : "Includes the investing share: add an investment platform to split it",
      color: colors.brand,
      amount: toSavings - plan.split.emergency,
      target: savingsPlatform,
    },
    toInvest > 0 && {
      key: "invest",
      label: "Investing",
      hint: `${settings.investSharePct}% of what's left after the emergency fund`,
      color: "#8b5cf6",
      amount: toInvest,
      target: investPlatform,
    },
  ].filter(Boolean) as { key: string; label: string; hint: string; color: string; amount: number; target?: Platform }[];

  const goalPct = plan.goal > 0 ? Math.round((plan.setAsideThisMonth / plan.goal) * 100) : 0;
  const upcoming = plan.series.flatMap((p) => p.events).sort((a, b) => a.date.localeCompare(b.date));
  const chartData = plan.series.map((p) => ({ ...p, label: String(parseISO(p.date).getUTCDate()) }));
  const trim = budgetLines.slice(0, 3);

  const headline = (() => {
    if (plan.recommended > 0) return "Set aside now";
    if (plan.shortfall > 0) return "Hold off this month";
    if (plan.goal > 0 && plan.goalRemaining === 0) return "This month's goal is reached";
    if (plan.arrivals.length) return "Wait for your next payment";
    return "Nothing to set aside yet";
  })();

  return (
    <>
      <PageHeader
        title="Savings plan"
        description={`Set money aside as soon as it's safe, so your everyday platforms never run dry before ${endLabel}.`}
        actions={pocket.canEdit && <PlanSettingsDialog pocketId={pocket.id} settings={settings} currency={B} autoFloor={plan.floorIsAuto ? plan.floor : null} />}
      />

      <div className={s.stack}>
        {!savingsPlatform && (
          <MessageBar intent="info" layout="multiline">
            <MessageBarBody>
              <MessageBarTitle>Where should the money go?</MessageBarTitle>
              Mark a platform as <b>Savings</b> (and optionally one as <b>Investment</b>) on the <NextLink href={`${base}/platforms`}>Platforms</NextLink> page. A
              savings account or a separate MVola works well: money there is left out of everyday spending.
            </MessageBarBody>
          </MessageBar>
        )}
        {missingRates.length > 0 && (
          <MessageBar intent="warning">
            <MessageBarBody>
              No exchange rate for {missingRates.join(", ")}: those amounts are left out. <NextLink href={`${base}/settings`}>Set rates</NextLink>
            </MessageBarBody>
          </MessageBar>
        )}
        {plan.shortfall > 0 && (
          <MessageBar intent="error" layout="multiline">
            <MessageBarBody>
              <MessageBarTitle>
                On {formatLongDay(plan.low.date)} you&apos;d be down to {fmt(plan.low.balance)}, {fmt(plan.shortfall)} under your safety floor.
              </MessageBarTitle>
              {trim.length > 0 ? (
                <>
                  Trim planned spending first: {trim.map((l, i) => (
                    <span key={l.id}>
                      {i > 0 && ", "}
                      <NextLink href={`${base}/budgets/${l.budgetId}`}>{l.name}</NextLink> ({fmt(l.remaining)} left)
                    </span>
                  ))}
                  , or move a payment to after money comes in.
                </>
              ) : (
                "Cut back on everyday spending or bring a payment forward."
              )}
            </MessageBarBody>
          </MessageBar>
        )}
        {plan.shortfall === 0 && plan.goalGap > 0 && (
          <MessageBar intent="warning" layout="multiline">
            <MessageBarBody>
              <MessageBarTitle>{fmt(plan.goalGap)} of your goal isn&apos;t safe to move this month.</MessageBarTitle>
              {trim.length > 0
                ? `Spending less on ${trim
                    .slice(0, 2)
                    .map((l) => l.name)
                    .join(" or ")} would free it, or lower your goal in Plan settings.`
                : "Spend a little less day to day, or lower your goal in Plan settings."}
            </MessageBarBody>
          </MessageBar>
        )}
      </div>

      <div className={s.grid}>
        <Surface className={s.span8}>
          <Text weight="semibold" size={400}>
            {headline}
          </Text>
          <div className={mergeClasses(s.big, "num")}>
            <span className={s.safe}>{fmt(plan.recommended)}</span>
          </div>
          <Text className={s.muted}>
            {plan.recommended > 0
              ? `Keeps your everyday platforms above ${fmt(plan.floor)} every day until ${endLabel}, even after the payments below.`
              : plan.shortfall > 0
                ? "Moving money now would leave you short before the month ends."
                : plan.arrivals.length
                  ? `Your everyday money is needed until ${formatShortDate(plan.arrivals[0].date)}. Set money aside once it arrives.`
                  : `Your everyday platforms stay above ${fmt(plan.floor)} until ${endLabel}.`}
          </Text>

          {moves.length > 0 && (
            <div className={s.moves}>
              {moves.map((m) => {
                const source = sourceFor(m.target, m.amount);
                const amount = source ? fromBase(m.amount, source.currency, B, pocket.rates) : undefined;
                return (
                  <div key={m.key} className={s.move}>
                    <span className={s.dot} style={{ backgroundColor: m.color }} aria-hidden />
                    <span className={s.moveText}>
                      <Text weight="semibold">{m.label}</Text>
                      <Text size={200} className={s.muted}>
                        {m.target ? `To ${m.target.name} · ` : ""}
                        {m.hint}
                      </Text>
                    </span>
                    <Text weight="semibold" className="num">
                      {fmt(m.amount)}
                    </Text>
                    {pocket.canEdit && m.target && source ? (
                      <TransferDialog
                        pocketId={pocket.id}
                        platforms={pocket.platforms}
                        title={`Set aside for ${m.label.toLowerCase()}`}
                        defaults={{ fromId: source.id, toId: m.target.id, amount, note: `Savings plan: ${m.label}` }}
                        trigger={
                          <Button className={s.moveBtn} appearance="primary" size="small" icon={<ArrowRight16Regular />} iconPosition="after">
                            Move
                          </Button>
                        }
                      />
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {plan.extra > 0 && (
            <Text size={200} className={s.muted} style={{ display: "block", marginTop: 12 }}>
              You could move up to {fmt(plan.extra)} more and still stay above your floor.
            </Text>
          )}
        </Surface>

        <Surface className={s.span4} title="This month's goal">
          <div className={s.goalTop}>
            <Text size={600} weight="semibold" className="num">
              {fmt(plan.setAsideThisMonth)}
            </Text>
            <Text className={s.muted}>of {fmt(plan.goal)}</Text>
          </div>
          <Meter goal used={plan.setAsideThisMonth} limit={plan.goal} label="Set aside this month" />
          <Text size={200} className={s.muted} style={{ display: "block", marginTop: 8 }}>
            {plan.goal > 0 ? `${goalPct}% done · ` : ""}
            {settings.saveGoalPct}% of {fmt(incomeThisMonth)} income this month (received and expected)
          </Text>
          <div style={{ marginTop: 16 }}>
            <div className={s.kv}>
              <Text className={s.muted}>Emergency fund</Text>
              <Text weight="semibold" className="num">
                {fmt(savingsBalance)} / {fmt(plan.emergencyTarget)}
              </Text>
            </div>
            <Meter goal thin used={savingsBalance} limit={plan.emergencyTarget} label="Emergency fund" />
            <div className={s.kv} style={{ marginTop: 8 }}>
              <Text className={s.muted}>Invested</Text>
              <Text weight="semibold" className="num">
                {fmt(investBalance)}
              </Text>
            </div>
          </div>
        </Surface>

        <Surface className={s.span12} title={`Everyday money until ${endLabel}`}>
          <div className={s.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <defs>
                  <linearGradient id="plan-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor={colors.brand} stopOpacity={0.28} />
                    <stop offset="1" stopColor={colors.brand} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={colors.grid} />
                <XAxis dataKey="label" tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis
                  domain={[(min: number) => Math.min(0, min), "auto"]}
                  tick={{ fill: colors.axis, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v: number) => (Math.abs(v) >= 1_000_000 ? `${v / 1_000_000}M` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <ChartTooltip content={<PlanTip currency={B} recommended={plan.recommended} />} />
                <ReferenceLine y={plan.floor} stroke={colors.over} strokeDasharray="5 5" label={{ value: "floor", position: "insideBottomRight", fill: colors.over, fontSize: 11 }} />
                <Area type="monotone" dataKey="balance" stroke={colors.brand} strokeWidth={2} fill="url(#plan-fill)" animationDuration={900} />
                {plan.recommended > 0 && (
                  <Line type="monotone" dataKey="after" stroke={colors.income} strokeWidth={2} strokeDasharray="6 4" dot={false} animationDuration={900} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className={s.legend}>
            <span className={s.key}>
              <span className={s.keyLine} style={{ backgroundColor: colors.brand }} /> If you keep everything
            </span>
            {plan.recommended > 0 && (
              <span className={s.key}>
                <span className={s.keyLine} style={{ backgroundColor: colors.income }} /> After setting aside {fmt(plan.recommended)}
              </span>
            )}
            <span className={s.key}>
              <span className={s.keyLine} style={{ backgroundColor: colors.over }} /> Safety floor {fmt(plan.floor)}
              {plan.floorIsAuto ? " (one week of usual spending)" : ""}
            </span>
            <span className={s.key}>Month ends at {fmt(plan.endBalance - plan.recommended)}</span>
          </div>
        </Surface>

        <Surface className={s.span7} title="What the plan counts on">
          <ul className={s.list}>
            {upcoming.map((e, i) => (
              <EventRow key={i} e={e} currency={B} />
            ))}
            {spreadSpending > 0 && (
              <li className={s.row}>
                <Text size={200} className={s.muted}>
                  Spread
                </Text>
                <span className={s.rowText}>
                  <Text>Budget lines with no date</Text>
                  <Text size={200} className={s.muted}>
                    Spread over the {plan.daysLeft} days left
                  </Text>
                </span>
                <Text className="num">{fmt(-spreadSpending, { sign: true })}</Text>
              </li>
            )}
            <li className={s.row}>
              <Text size={200} className={s.muted}>
                Every day
              </Text>
              <span className={s.rowText}>
                <Text>Spending outside the budget</Text>
                <Text size={200} className={s.muted}>
                  From your last 3 months (cash with a weekly limit counts its limit) · usual month {fmt(avgMonthlySpending)}
                </Text>
              </span>
              <Text className="num">{fmt(-dailySpending, { sign: true })}/day</Text>
            </li>
          </ul>
          {late.length > 0 && (
            <Text size={200} className={s.muted} style={{ display: "block", marginTop: 10 }}>
              Not counted because they&apos;re late: {late.map((l) => `${l.label} (${fmt(l.amount)}, due ${formatShortDate(l.date)})`).join(", ")}. Mark them
              received on <NextLink href={`${base}/expected`}>Expected payments</NextLink> once they arrive.
            </Text>
          )}
        </Surface>

        <Surface className={s.span5} title="When money arrives">
          {plan.arrivals.length ? (
            <>
              {plan.arrivals.map((a, i) => (
                <div key={i} className={s.arrival}>
                  <Text weight="semibold">
                    {formatDay(a.date)} · {a.label}
                  </Text>
                  <Text>
                    Set aside up to{" "}
                    <b className="num" style={{ color: tokens.colorBrandForeground1 }}>
                      {fmt(a.unlocks)}
                    </b>{" "}
                    more the day it lands
                  </Text>
                </div>
              ))}
              <Text size={200} className={s.muted}>
                Moving money the day you&apos;re paid, before spending starts, is the easiest way to save.
              </Text>
            </>
          ) : (
            <Text className={s.muted}>
              No more payments expected this month. Add them on <NextLink href={`${base}/expected`}>Expected payments</NextLink> so the plan can count on them.
            </Text>
          )}
          {budgetLines.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <Text weight="semibold">Biggest planned spending left</Text>
              {budgetLines.slice(0, 4).map((l) => (
                <div key={l.id} className={s.kv}>
                  <NextLink href={`${base}/budgets/${l.budgetId}`} style={{ textDecoration: "none" }}>
                    <Text>{l.name}</Text>{" "}
                    <Text size={200} className={s.muted}>
                      {l.platform}
                    </Text>
                  </NextLink>
                  <Text className="num">{fmt(l.remaining)}</Text>
                </div>
              ))}
            </div>
          )}
        </Surface>
      </div>
    </>
  );
}

function EventRow({ e, currency }: { e: PlanEvent; currency: string }) {
  const s = useStyles();
  return (
    <li className={s.row}>
      <Text size={200} className={s.muted}>
        {formatDay(e.date)}
      </Text>
      <span className={s.rowText}>
        <Text>
          {e.label}{" "}
          <Badge size="small" appearance="tint" color={e.kind === "income" ? "success" : e.kind === "debt" ? "warning" : "informative"}>
            {e.kind === "income" ? "expected" : e.kind === "debt" ? "debt" : "budget"}
          </Badge>
        </Text>
        {e.detail && (
          <Text size={200} className={s.muted}>
            {e.detail}
          </Text>
        )}
      </span>
      <Text className={mergeClasses("num", e.amount > 0 && s.in)}>{formatAmount(e.amount, currency, { sign: true })}</Text>
    </li>
  );
}

function PlanTip({
  active,
  payload,
  currency,
  recommended,
}: {
  active?: boolean;
  payload?: { payload: { date: string; balance: number; after: number; events: PlanEvent[] } }[];
  currency: string;
  recommended: number;
}) {
  const s = useStyles();
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className={s.tip}>
      <Text weight="semibold">{formatDay(p.date)}</Text>
      <div className="num">Balance {formatAmount(p.balance, currency)}</div>
      {recommended > 0 && <div className="num">After setting aside {formatAmount(p.after, currency)}</div>}
      {p.events.map((e, i) => (
        <div key={i} className="num" style={{ color: e.amount > 0 ? tokens.colorPaletteGreenForeground1 : undefined }}>
          {e.label}: {formatAmount(e.amount, currency, { sign: true })}
        </div>
      ))}
    </div>
  );
}

function PlanSettingsDialog({ pocketId, settings, currency, autoFloor }: { pocketId: string; settings: PlanSettings; currency: string; autoFloor: number | null }) {
  return (
    <FormDialog
      title="Plan settings"
      submitLabel="Save settings"
      success="Plan settings saved"
      onSubmit={(fd) => savePlanSettings(pocketId, fd)}
      trigger={<Button icon={<Settings20Regular />}>Plan settings</Button>}
    >
      <AmountField
        name="safetyFloor"
        label="Safety floor"
        currency={currency}
        required={false}
        defaultValue={settings.safetyFloor ?? ""}
        hint={`The least you want on everyday platforms at any time. Leave empty for automatic: one week of usual spending${autoFloor != null ? ` (${formatAmount(autoFloor, currency)} now)` : ""}.`}
      />
      <FormGrid>
        <Field label="Savings goal" hint="Share of each month's income to set aside.">
          <Input name="saveGoalPct" type="number" min={0} max={100} step={1} defaultValue={String(settings.saveGoalPct)} contentAfter="%" />
        </Field>
        <Field label="Emergency fund" hint="Months of usual spending to keep in savings first.">
          <Input name="emergencyMonths" type="number" min={0} max={24} step={0.5} defaultValue={String(settings.emergencyMonths)} contentAfter="months" />
        </Field>
      </FormGrid>
      <Field label="Investing share" hint="Once the emergency fund is full, the part of what you set aside that goes to your investment platform. Your own rule: the app doesn't pick investments.">
        <Input name="investSharePct" type="number" min={0} max={100} step={5} defaultValue={String(settings.investSharePct)} contentAfter="%" />
      </Field>
    </FormDialog>
  );
}
