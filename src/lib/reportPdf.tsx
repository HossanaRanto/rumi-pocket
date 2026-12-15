import "server-only";
import path from "node:path";
import { Circle, Document, Font, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { formatShortDate, formatWeek } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { MonthlyReport } from "@/lib/report";

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files");
let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Jakarta",
    fonts: [
      { src: path.join(FONT_DIR, "plus-jakarta-sans-latin-400-normal.woff"), fontWeight: 400 },
      { src: path.join(FONT_DIR, "plus-jakarta-sans-latin-600-normal.woff"), fontWeight: 600 },
      { src: path.join(FONT_DIR, "plus-jakarta-sans-latin-700-normal.woff"), fontWeight: 700 },
      { src: path.join(FONT_DIR, "plus-jakarta-sans-latin-800-normal.woff"), fontWeight: 800 },
    ],
  });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

const INK = "#14213d";
const BLUE = "#2460e8";
const CYAN = "#14b8c4";
const MUTED = "#5b6b8c";
const LINE = "#e3e9f5";
const WASH = "#f2f6fd";
const RED = "#d92d4a";
const GREEN = "#0f9d6b";
const AMBER = "#d97706";

/** The font has no narrow no-break space (French number grouping): use a normal no-break space. */
const t = (s: string) => s.replace(/ /g, " ");

const s = StyleSheet.create({
  page: { fontFamily: "Jakarta", fontSize: 9.5, color: INK, paddingTop: 44, paddingBottom: 52, paddingHorizontal: 44, lineHeight: 1.4 },
  footer: { position: "absolute", bottom: 22, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: MUTED },
  eyebrow: { fontSize: 9, color: BLUE, fontWeight: 700, marginBottom: 4 },
  h1: { fontSize: 26, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.1 },
  h2: { fontSize: 15, fontWeight: 700, marginBottom: 10, marginTop: 4, letterSpacing: -0.2 },
  h3: { fontSize: 10.5, fontWeight: 700, marginBottom: 6 },
  muted: { color: MUTED },
  row: { flexDirection: "row" },
  card: { backgroundColor: WASH, borderRadius: 12, padding: 14 },
  kpis: { flexDirection: "row", gap: 10, marginTop: 18 },
  kpi: { flex: 1, backgroundColor: WASH, borderRadius: 12, padding: 12 },
  kpiLabel: { fontSize: 8, color: MUTED, marginBottom: 3 },
  kpiValue: { fontSize: 13.5, fontWeight: 700, letterSpacing: -0.2 },
  kpiNote: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  section: { marginTop: 22 },
  table: { borderTopWidth: 1, borderTopColor: LINE },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: LINE, paddingVertical: 5, alignItems: "center" },
  th: { fontSize: 7.5, color: MUTED, fontWeight: 600 },
  num: { textAlign: "right" },
  barTrack: { height: 6, backgroundColor: "#e6ecf8", borderRadius: 3, flexGrow: 1 },
  bullet: { flexDirection: "row", gap: 8, marginBottom: 7 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 4 },
  badge: { fontSize: 7, paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 6, fontWeight: 600 },
});

function Footer({ r }: { r: MonthlyReport }) {
  return (
    <View style={s.footer} fixed>
      <Text>
        Rumi Pocket · {r.pocketName} · {r.monthLabel}
      </Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

function ScoreRing({ score, size = 110 }: { score: number; size?: number }) {
  const r = size / 2 - 9;
  const c = size / 2;
  const a = (Math.min(score, 99.9) / 100) * Math.PI * 2;
  const x = c + r * Math.sin(a);
  const y = c - r * Math.cos(a);
  const large = a > Math.PI ? 1 : 0;
  const color = score >= 70 ? GREEN : score >= 50 ? AMBER : RED;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke="#e1e8f6" strokeWidth={10} fill="none" />
        {score > 0 && <Path d={`M ${c} ${c - r} A ${r} ${r} 0 ${large} 1 ${x} ${y}`} stroke={color} strokeWidth={10} fill="none" strokeLinecap="round" />}
      </Svg>
      <Text style={{ position: "absolute", top: size / 2 - 22, left: 0, width: size, textAlign: "center", fontSize: 28, fontWeight: 800, letterSpacing: -1 }}>{score}</Text>
      <Text style={{ position: "absolute", top: size / 2 + 13, left: 0, width: size, textAlign: "center", fontSize: 7.5, color: MUTED }}>out of 100</Text>
    </View>
  );
}

function Bar({ value, max, color = BLUE }: { value: number; max: number; color?: string }) {
  const w = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={s.barTrack}>
      <View style={{ width: `${w * 100}%`, height: 6, backgroundColor: color, borderRadius: 3 }} />
    </View>
  );
}

function Kpi({ label, value, note, color }: { label: string; value: string; note?: string; color?: string }) {
  return (
    <View style={s.kpi}>
      <Text style={s.kpiLabel}>{label}</Text>
      <Text style={[s.kpiValue, color ? { color } : {}]}>{t(value)}</Text>
      {note && <Text style={s.kpiNote}>{t(note)}</Text>}
    </View>
  );
}

function Bullets({ items, color }: { items: string[]; color: string }) {
  return (
    <View>
      {items.map((x, i) => (
        <View key={i} style={s.bullet} wrap={false}>
          <View style={[s.dot, { backgroundColor: color }]} />
          <Text style={{ flex: 1 }}>{t(x)}</Text>
        </View>
      ))}
    </View>
  );
}

const change = (now: number, before: number) => (before > 0 ? `${now >= before ? "+" : "−"}${Math.round(Math.abs(now / before - 1) * 100)}% vs last month` : "No data for last month");

export function ReportDocument({ r }: { r: MonthlyReport }) {
  const B = r.base;
  const f = (v: number, c = B, sign = false) => t(formatAmount(v, c, { sign }));
  const maxCat = Math.max(...r.categories.map((c) => c.amount), 1);
  const statusColor = { settled: GREEN, "on track": GREEN, ahead: GREEN, behind: RED, "no plan": MUTED } as const;

  return (
    <Document title={`${r.monthLabel} money report · ${r.pocketName}`} author="Rumi Pocket" subject="Monthly money report" creator="Rumi Pocket">
      {/* 1. Summary */}
      <Page size="A4" style={s.page}>
        <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
          <View style={{ flex: 1, paddingRight: 20 }}>
            <Text style={s.eyebrow}>Monthly money report · {r.pocketName}</Text>
            <Text style={s.h1}>{r.monthLabel}</Text>
            <Text style={[s.muted, { marginTop: 8, maxWidth: 300 }]}>
              {r.partial ? `Month in progress: figures up to ${formatShortDate(r.periodEnd)}.` : "The full month, from the first to the last day."} Amounts in{" "}
              {B === "MGA" ? "Ariary (Ar)" : B}.
            </Text>
          </View>
          <View style={{ alignItems: "center" }}>
            <ScoreRing score={r.score.total} />
            <Text style={{ fontWeight: 700, marginTop: 4 }}>{r.score.grade}</Text>
          </View>
        </View>

        <View style={s.kpis}>
          <Kpi label="Income" value={f(r.summary.income)} note={change(r.summary.income, r.summary.prevIncome)} />
          <Kpi label="Spending" value={f(r.summary.spending)} note={change(r.summary.spending, r.summary.prevSpending)} />
          <Kpi
            label="Kept"
            value={f(r.summary.kept, B, true)}
            note={r.summary.savingsRate == null ? "No income" : `${Math.round(r.summary.savingsRate * 100)}% of income`}
            color={r.summary.kept < 0 ? RED : GREEN}
          />
        </View>
        <View style={[s.kpis, { marginTop: 10 }]}>
          <Kpi label="Net worth at month end" value={f(r.netWorth.end)} note={`${f(r.netWorth.change, B, true)} over the month`} />
          <Kpi label="Moved to savings & investment" value={f(r.saving.movedToSavings + r.saving.movedToInvestment)} />
          <Kpi label="Debt repaid" value={f(r.debtTotals.repaid)} note={r.debtTotals.owed > 0 ? `${f(r.debtTotals.owed)} still owed` : "Nothing owed"} />
        </View>

        <View style={[s.section, s.row, { gap: 16 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>What went well</Text>
            {r.wins.length ? <Bullets items={r.wins} color={GREEN} /> : <Text style={s.muted}>Nothing stood out this month.</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>Do next</Text>
            <Bullets items={r.actions.slice(0, 4)} color={BLUE} />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.h2}>Where the money is</Text>
          <View style={s.table}>
            <View style={s.tr}>
              <Text style={[s.th, { flex: 2 }]}>Platform</Text>
              <Text style={[s.th, s.num, { flex: 1.3 }]}>Start of month</Text>
              <Text style={[s.th, s.num, { flex: 1.3 }]}>End of month</Text>
              <Text style={[s.th, s.num, { flex: 1.3 }]}>Change</Text>
            </View>
            {r.netWorth.platforms.map((p) => (
              <View key={p.name} style={s.tr} wrap={false}>
                <View style={[s.row, { flex: 2, alignItems: "center", gap: 6 }]}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.color ?? BLUE }} />
                  <Text>{p.name}</Text>
                  {p.purpose !== "spending" && <Text style={[s.badge, { backgroundColor: "#e5f6ef", color: GREEN }]}>{p.purpose === "savings" ? "Savings" : "Investment"}</Text>}
                </View>
                <Text style={[s.num, { flex: 1.3 }]}>{f(p.start, p.currency)}</Text>
                <Text style={[s.num, { flex: 1.3, fontWeight: 600 }]}>{f(p.end, p.currency)}</Text>
                <Text style={[s.num, { flex: 1.3, color: p.end - p.start < 0 ? RED : p.end - p.start > 0 ? GREEN : MUTED }]}>{f(p.end - p.start, p.currency, true)}</Text>
              </View>
            ))}
          </View>
        </View>
        <Footer r={r} />
      </Page>

      {/* 2. Spending */}
      <Page size="A4" style={s.page}>
        <Text style={s.eyebrow}>Spending</Text>
        <Text style={s.h2}>Where it went</Text>
        {r.categories.length === 0 ? (
          <Text style={s.muted}>No spending recorded this month.</Text>
        ) : (
          r.categories.slice(0, 12).map((c) => (
            <View key={c.name} style={[s.row, { alignItems: "center", gap: 10, marginBottom: 7 }]} wrap={false}>
              <Text style={{ width: 130 }}>{c.name}</Text>
              <Bar value={c.amount} max={maxCat} color={c.color ?? BLUE} />
              <Text style={[s.num, { width: 84, fontWeight: 600 }]}>{f(c.amount)}</Text>
              <Text style={[s.num, s.muted, { width: 34 }]}>{Math.round(c.share * 100)}%</Text>
            </View>
          ))
        )}

        {r.topExpenses.length > 0 && (
          <View style={s.section}>
            <Text style={s.h3}>Biggest expenses</Text>
            <View style={s.table}>
              {r.topExpenses.map((e, i) => (
                <View key={i} style={s.tr} wrap={false}>
                  <Text style={[s.muted, { width: 52 }]}>{formatShortDate(e.date)}</Text>
                  <Text style={{ flex: 2 }}>{e.description}</Text>
                  <Text style={[s.muted, { flex: 1 }]}>{e.category}</Text>
                  <Text style={[s.num, { width: 90, fontWeight: 600 }]}>{f(e.amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {r.cash.length > 0 && (
          <View style={s.section}>
            <Text style={s.h3}>Cash, week by week</Text>
            {r.cash.map((c) => (
              <View key={c.name} style={{ marginBottom: 10 }} wrap={false}>
                <Text style={[s.muted, { marginBottom: 4 }]}>
                  {c.name}
                  {c.limit ? ` · limit ${f(c.limit, c.currency)} a week` : ""}
                </Text>
                {c.weeks.map((w) => (
                  <View key={w.week} style={[s.row, { alignItems: "center", gap: 10, marginBottom: 4 }]}>
                    <Text style={{ width: 130 }}>{t(formatWeek(w.week))}</Text>
                    <Bar value={w.spent} max={Math.max(c.limit ?? 0, ...c.weeks.map((x) => x.spent), 1)} color={c.limit && w.spent > c.limit ? RED : CYAN} />
                    <Text style={[s.num, { width: 84 }]}>{f(w.spent, c.currency)}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        <View style={[s.section, s.card]} wrap={false}>
          <Text style={s.h3}>Tracking accuracy</Text>
          <Text>
            {r.tracking.untracked > 0
              ? t(`${formatAmount(r.tracking.untracked, B)} was spent without a record (${Math.round(r.tracking.untrackedShare * 100)}% of spending), found when balances were counted or fixed.`)
              : "No money went missing: every expense was recorded."}
            {r.tracking.found > 0 ? t(` ${formatAmount(r.tracking.found, B)} turned up that wasn't recorded.`) : ""}
            {r.tracking.fixed ? " The month-end fix was done." : " The month-end fix isn't done yet."}
          </Text>
        </View>
        <Footer r={r} />
      </Page>

      {/* 3. Budgets */}
      <Page size="A4" style={s.page}>
        <Text style={s.eyebrow}>Budgets</Text>
        <Text style={s.h2}>Plan against reality</Text>
        {r.budgets.length === 0 ? (
          <Text style={s.muted}>No budget was set for this month.</Text>
        ) : (
          <>
            <View style={[s.kpis, { marginTop: 0, marginBottom: 14 }]}>
              <Kpi label="Planned" value={f(r.budgetTotals.planned)} />
              <Kpi label="Spent" value={f(r.budgetTotals.actual)} />
              <Kpi label="Over plan" value={f(r.budgetTotals.over)} color={r.budgetTotals.over > 0 ? RED : undefined} note={`${r.budgetTotals.linesOver} of ${r.budgetTotals.linesTotal} lines`} />
              <Kpi label="Unplanned" value={f(r.budgetTotals.unplanned)} color={r.budgetTotals.unplanned > 0 ? AMBER : undefined} />
            </View>
            {r.budgets.map((b) => (
              <View key={b.platform} style={{ marginBottom: 16 }}>
                <View style={[s.row, { justifyContent: "space-between", marginBottom: 4 }]}>
                  <Text style={s.h3}>{b.platform}</Text>
                  <Text style={s.muted}>
                    {f(b.actual, b.currency)} of {f(b.planned, b.currency)}
                  </Text>
                </View>
                <View style={s.table}>
                  <View style={s.tr}>
                    <Text style={[s.th, { flex: 2 }]}>Line</Text>
                    <Text style={[s.th, s.num, { flex: 1 }]}>Planned</Text>
                    <Text style={[s.th, s.num, { flex: 1 }]}>Real</Text>
                    <Text style={[s.th, s.num, { flex: 1 }]}>Difference</Text>
                  </View>
                  {b.lines.map((l, i) => {
                    const d = l.planned - l.actual;
                    return (
                      <View key={i} style={s.tr} wrap={false}>
                        <View style={[s.row, { flex: 2, gap: 6, alignItems: "center", paddingLeft: l.sub ? 14 : 0 }]}>
                          <Text style={l.sub ? { color: MUTED } : { fontWeight: 600 }}>{l.name}</Text>
                          {l.unplanned && <Text style={[s.badge, { backgroundColor: "#fdf1e2", color: AMBER }]}>Unplanned</Text>}
                        </View>
                        <Text style={[s.num, { flex: 1 }]}>{f(l.planned, b.currency)}</Text>
                        <Text style={[s.num, { flex: 1, fontWeight: 600 }]}>{f(l.actual, b.currency)}</Text>
                        <Text style={[s.num, { flex: 1, color: d < 0 && !l.fromLimit ? RED : MUTED }]}>{l.fromLimit ? "–" : d < 0 ? `${f(-d, b.currency)} over` : `${f(d, b.currency)} left`}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </>
        )}
        <Footer r={r} />
      </Page>

      {/* 4. Debts and saving */}
      <Page size="A4" style={s.page}>
        <Text style={s.eyebrow}>Debts and saving</Text>
        <Text style={s.h2}>Debts</Text>
        {r.debts.length === 0 ? (
          <Text style={s.muted}>No debts this month.</Text>
        ) : (
          <View style={s.table}>
            <View style={s.tr}>
              <Text style={[s.th, { flex: 1.6 }]}>With</Text>
              <Text style={[s.th, s.num, { flex: 1.1 }]}>Paid this month</Text>
              <Text style={[s.th, s.num, { flex: 1.1 }]}>Left</Text>
              <Text style={[s.th, { flex: 1.5, paddingLeft: 12 }]}>Status</Text>
            </View>
            {r.debts.map((d, i) => (
              <View key={i} style={s.tr} wrap={false}>
                <View style={{ flex: 1.6 }}>
                  <Text style={{ fontWeight: 600 }}>{d.counterparty}</Text>
                  <Text style={[s.muted, { fontSize: 7.5 }]}>{d.direction === "borrowed" ? "You owe" : "Owes you"}</Text>
                </View>
                <Text style={[s.num, { flex: 1.1 }]}>{f(d.paidThisMonth, d.currency)}</Text>
                <Text style={[s.num, { flex: 1.1, fontWeight: 600 }]}>{f(d.remaining, d.currency)}</Text>
                <View style={{ flex: 1.5, paddingLeft: 12 }}>
                  <Text style={{ color: statusColor[d.status], fontWeight: 600 }}>
                    {d.status === "behind" ? `Behind by ${f(d.behind, d.currency)}` : d.status[0].toUpperCase() + d.status.slice(1)}
                  </Text>
                  {d.next && d.status !== "settled" && <Text style={[s.muted, { fontSize: 7.5 }]}>{t(`Next: ${formatAmount(d.next.amount, d.currency)} on ${formatShortDate(d.next.date)}`)}</Text>}
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={s.section}>
          <Text style={s.h2}>Saving</Text>
          <View style={[s.kpis, { marginTop: 0 }]}>
            <Kpi label="Moved to savings" value={f(r.saving.movedToSavings)} />
            <Kpi label="Moved to investment" value={f(r.saving.movedToInvestment)} />
            <Kpi label="Savings balance" value={f(r.saving.savingsBalance)} />
            <Kpi label="Investment balance" value={f(r.saving.investmentBalance)} />
          </View>
          <View style={[s.card, { marginTop: 10 }]} wrap={false}>
            <Text style={s.h3}>Safety net</Text>
            {r.saving.emergencyMonths == null ? (
              <Text style={s.muted}>Not enough spending history to measure it yet.</Text>
            ) : (
              <>
                <View style={[s.row, { alignItems: "center", gap: 10, marginBottom: 4 }]}>
                  <Bar value={r.saving.emergencyMonths} max={r.saving.emergencyGoalMonths} color={r.saving.emergencyMonths >= r.saving.emergencyGoalMonths ? GREEN : AMBER} />
                  <Text style={{ width: 120, textAlign: "right", fontWeight: 600 }}>
                    {r.saving.emergencyMonths.toFixed(1)} of {r.saving.emergencyGoalMonths} months
                  </Text>
                </View>
                <Text style={s.muted}>Your savings would cover this many months of your usual spending.</Text>
              </>
            )}
          </View>
        </View>

        {(r.expected.receivedCount > 0 || r.expected.late.length > 0) && (
          <View style={s.section} wrap={false}>
            <Text style={s.h3}>Money you were expecting</Text>
            <Text>
              {r.expected.receivedCount > 0 ? t(`${r.expected.receivedCount} payment(s) arrived, ${formatAmount(r.expected.received, B)} in all. `) : ""}
              {r.expected.late.length > 0 ? t(`Still waiting for: ${r.expected.late.map((e) => `${e.title} (${formatAmount(e.amount, B)})`).join(", ")}.`) : "Nothing is late."}
            </Text>
          </View>
        )}
        <Footer r={r} />
      </Page>

      {/* 5. Evaluation */}
      <Page size="A4" style={s.page}>
        <Text style={s.eyebrow}>Evaluation</Text>
        <Text style={s.h2}>
          How the month went: {r.score.total}/100, {r.score.grade.toLowerCase()}
        </Text>
        {r.score.parts.map((p) => (
          <View key={p.label} style={{ marginBottom: 12 }} wrap={false}>
            <View style={[s.row, { alignItems: "center", gap: 10, marginBottom: 3 }]}>
              <Text style={{ width: 110, fontWeight: 600 }}>{p.label}</Text>
              <Bar value={p.score} max={100} color={p.score >= 70 ? GREEN : p.score >= 50 ? AMBER : RED} />
              <Text style={[s.num, { width: 40, fontWeight: 700 }]}>{p.score}</Text>
            </View>
            <Text style={[s.muted, { marginLeft: 120 }]}>
              {t(p.detail)} Weight {p.weight}%.
            </Text>
          </View>
        ))}

        <View style={s.section}>
          <Text style={s.h2}>Your plan for next month</Text>
          <Bullets items={r.actions} color={BLUE} />
        </View>
        <Text style={[s.muted, { marginTop: 18, fontSize: 7.5 }]}>
          The score weighs saving (30%), budget discipline (25%), debts, tracking and safety net (15% each). These are budgeting suggestions from your own data, not
          financial or investment advice.
        </Text>
        <Footer r={r} />
      </Page>
    </Document>
  );
}

export async function renderReportPdf(r: MonthlyReport): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<ReportDocument r={r} />);
}
