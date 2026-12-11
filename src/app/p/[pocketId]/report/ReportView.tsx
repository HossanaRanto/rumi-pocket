"use client";

import { Badge, Button, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { ArrowDownload20Regular, DocumentPdf20Regular, SlideText20Regular } from "@fluentui/react-icons";
import { MonthPicker } from "@/components/MonthPicker";
import { Meter } from "@/components/Meter";
import { PageHeader, Surface } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { MonthlyReport } from "@/lib/report";

const useStyles = makeStyles({
  top: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "16px" },
  downloads: { display: "flex", gap: "8px", flexWrap: "wrap" },
  full: { gridColumn: "1 / -1" },
  grid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "16px",
    alignItems: "start",
    "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
  hero: { display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "24px", alignItems: "center", "@media (max-width: 560px)": { gridTemplateColumns: "1fr" } },
  ring: { position: "relative", width: "132px", height: "132px" },
  ringText: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
  kpis: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px", "@media (max-width: 560px)": { gridTemplateColumns: "1fr 1fr" } },
  kpi: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  red: { color: tokens.colorPaletteRedForeground1 },
  green: { color: tokens.colorPaletteGreenForeground1 },
  list: { margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "8px" },
  part: { display: "flex", flexDirection: "column", gap: "4px", padding: "8px 0" },
  partHead: { display: "flex", justifyContent: "space-between", gap: "8px" },
  row: { display: "flex", justifyContent: "space-between", gap: "12px", padding: "8px 0", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
});

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const s = useStyles();
  const r = 56;
  const c = 2 * Math.PI * r;
  const color = score >= 70 ? "#0f9d6b" : score >= 50 ? "#d97706" : "#d92d4a";
  return (
    <div className={s.ring} role="img" aria-label={`Score ${score} out of 100, ${grade}`}>
      <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden>
        <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(36,96,232,0.12)" strokeWidth="11" />
        <circle
          cx="66"
          cy="66"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`}
          transform="rotate(-90 66 66)"
        />
      </svg>
      <div className={s.ringText}>
        <Text size={800} weight="bold" className="num">
          {score}
        </Text>
        <Text size={200} weight="semibold" style={{ color }}>
          {grade}
        </Text>
      </div>
    </div>
  );
}

export function ReportView({ pocketId, report: r }: { pocketId: string; report: MonthlyReport }) {
  const s = useStyles();
  const B = r.base;
  const q = `?month=${r.month.slice(0, 7)}`;
  const hasData = r.summary.income > 0 || r.summary.spending > 0 || r.budgets.length > 0;

  return (
    <>
      <PageHeader
        title="Monthly report"
        description="Budget, spending, debts, saving and a score for the month, with what to do next. Download it as a PDF or as slides."
      />
      <div className={s.top}>
        <MonthPicker month={r.month} />
        <div className={s.downloads}>
          <Button as="a" href={`/p/${pocketId}/report/pdf${q}`} download appearance="primary" icon={<DocumentPdf20Regular />}>
            Download PDF
          </Button>
          <Button as="a" href={`/p/${pocketId}/report/pptx${q}`} download icon={<SlideText20Regular />}>
            Download PowerPoint
          </Button>
        </div>
      </div>

      <div className={s.grid}>
        <Surface className={s.full}>
          <div className={s.hero}>
            <ScoreRing score={r.score.total} grade={r.score.grade} />
            <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
              <div>
                <Text size={500} weight="semibold" block>
                  {r.summary.kept >= 0 ? `You kept ${formatAmount(r.summary.kept, B)}` : `You spent ${formatAmount(-r.summary.kept, B)} more than you earned`}
                </Text>
                <Text className={s.muted}>
                  {r.partial ? `Month in progress, up to ${formatShortDate(r.periodEnd)}.` : "Full month."}
                  {r.summary.savingsRate != null ? ` ${Math.round(r.summary.savingsRate * 100)}% of income kept; your goal is ${r.saving.saveGoalPct}%.` : ""}
                </Text>
              </div>
              <div className={s.kpis}>
                {[
                  ["Income", formatAmount(r.summary.income, B), null],
                  ["Spending", formatAmount(r.summary.spending, B), null],
                  ["Net worth", formatAmount(r.netWorth.end, B), `${formatAmount(r.netWorth.change, B, { sign: true })} this month`],
                  ["To savings & investment", formatAmount(r.saving.movedToSavings + r.saving.movedToInvestment, B), null],
                  ["Debt repaid", formatAmount(r.debtTotals.repaid, B), r.debtTotals.owed > 0 ? `${formatAmount(r.debtTotals.owed, B)} still owed` : null],
                  ["Untracked", formatAmount(r.tracking.untracked, B), r.tracking.fixed ? "Month-end fix done" : "Month-end fix not done"],
                ].map(([label, value, note]) => (
                  <div key={label} className={s.kpi}>
                    <Text size={200} className={s.muted}>
                      {label}
                    </Text>
                    <Text weight="semibold" className="num">
                      {value}
                    </Text>
                    {note && (
                      <Text size={100} className={s.muted}>
                        {note}
                      </Text>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Surface>

        <Surface title="Do next">
          <ul className={s.list}>
            {r.actions.map((a, i) => (
              <li key={i}>
                <Text>{a}</Text>
              </li>
            ))}
          </ul>
        </Surface>

        <Surface title="Score">
          {r.score.parts.map((p) => (
            <div key={p.label} className={s.part}>
              <div className={s.partHead}>
                <Text weight="semibold">{p.label}</Text>
                <Text weight="semibold" className={mergeClasses("num", p.score >= 70 ? s.green : p.score < 50 ? s.red : undefined)}>
                  {p.score}
                </Text>
              </div>
              <Meter used={p.score} limit={100} thin label={`${p.label} score`} />
              <Text size={200} className={s.muted}>
                {p.detail}
              </Text>
            </div>
          ))}
        </Surface>

        {r.wins.length > 0 && (
          <Surface title="What went well">
            <ul className={s.list}>
              {r.wins.map((w, i) => (
                <li key={i}>
                  <Text>{w}</Text>
                </li>
              ))}
            </ul>
          </Surface>
        )}

        <Surface title="Where it went">
          {r.categories.length === 0 ? (
            <Text className={s.muted}>No spending recorded.</Text>
          ) : (
            r.categories.slice(0, 8).map((c) => (
              <div key={c.name} className={s.row}>
                <Text>{c.name}</Text>
                <Text className="num">
                  {formatAmount(c.amount, B)} <span className={s.muted}>· {Math.round(c.share * 100)}%</span>
                </Text>
              </div>
            ))
          )}
        </Surface>

        {r.debts.length > 0 && (
          <Surface title="Debts">
            {r.debts.map((d, i) => (
              <div key={i} className={s.row}>
                <div>
                  <Text weight="semibold" block>
                    {d.counterparty}
                  </Text>
                  <Text size={200} className={s.muted}>
                    {d.direction === "borrowed" ? "You owe" : "Owes you"} {formatAmount(d.remaining, d.currency)}
                  </Text>
                </div>
                <Badge appearance="tint" color={d.status === "behind" ? "danger" : d.status === "no plan" ? "informative" : "success"}>
                  {d.status === "behind" ? `Behind ${formatAmount(d.behind, d.currency)}` : d.status}
                </Badge>
              </div>
            ))}
          </Surface>
        )}
      </div>
      {!hasData && (
        <Text className={s.muted} block style={{ marginTop: 16 }}>
          Nothing was recorded for this month yet, so the report is mostly empty.
        </Text>
      )}
      <Text size={200} className={s.muted} block style={{ marginTop: 16 }}>
        <ArrowDownload20Regular style={{ verticalAlign: "middle", marginRight: 4 }} />
        The PDF and slides include the full budget tables, cash weeks, net worth by platform and the safety net. They&apos;re budgeting suggestions from your own data,
        not financial advice.
      </Text>
    </>
  );
}
