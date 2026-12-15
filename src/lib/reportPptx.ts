import "server-only";
import PptxGenJS from "pptxgenjs";
import { formatShortDate } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { MonthlyReport } from "@/lib/report";

const INK = "14213D";
const BLUE = "2460E8";
const MUTED = "5B6B8C";
const WASH = "F2F6FD";
const LINE = "E3E9F5";
const RED = "D92D4A";
const GREEN = "0F9D6B";
const AMBER = "D97706";
const FONT = "Arial";

/** Not every font has the narrow no-break space used in French number grouping. */
const t = (s: string) => s.replace(/ /g, " ");
const hex = (c: string | null | undefined, fallback = BLUE) => (c && /^#?[0-9a-f]{6}$/i.test(c) ? c.replace("#", "").toUpperCase() : fallback);
const scoreColor = (v: number) => (v >= 70 ? GREEN : v >= 50 ? AMBER : RED);

export async function renderReportPptx(r: MonthlyReport): Promise<Buffer> {
  const B = r.base;
  const f = (v: number, c = B, sign = false) => t(formatAmount(v, c, { sign }));
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in
  pptx.author = "Rumi Pocket";
  pptx.company = "Rumi Pocket";
  pptx.title = `${r.monthLabel} money report · ${r.pocketName}`;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };

  pptx.defineSlideMaster({
    title: "RP",
    background: { color: "FFFFFF" },
    objects: [
      { rect: { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: BLUE } } },
      { text: { text: `Rumi Pocket · ${r.pocketName} · ${r.monthLabel}`, options: { x: 0.6, y: 7.0, w: 8, h: 0.3, fontSize: 9, color: MUTED, fontFace: FONT } } },
    ],
    slideNumber: { x: 12.3, y: 7.0, w: 0.5, h: 0.3, fontSize: 9, color: MUTED, fontFace: FONT },
  });

  const slide = (eyebrow: string, title: string) => {
    const s = pptx.addSlide({ masterName: "RP" });
    s.addText(eyebrow, { x: 0.6, y: 0.4, w: 12, h: 0.3, fontSize: 12, bold: true, color: BLUE, fontFace: FONT });
    s.addText(t(title), { x: 0.6, y: 0.7, w: 12, h: 0.7, fontSize: 28, bold: true, color: INK, fontFace: FONT });
    return s;
  };

  const kpi = (s: PptxGenJS.Slide, x: number, y: number, w: number, label: string, value: string, note?: string, color = INK) => {
    s.addShape(pptx.ShapeType.roundRect, { x, y, w, h: 1.35, fill: { color: WASH }, line: { color: WASH }, rectRadius: 0.15 });
    s.addText(label, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.3, fontSize: 11, color: MUTED, fontFace: FONT });
    s.addText(t(value), { x: x + 0.2, y: y + 0.42, w: w - 0.4, h: 0.5, fontSize: 22, bold: true, color, fontFace: FONT });
    if (note) s.addText(t(note), { x: x + 0.2, y: y + 0.92, w: w - 0.4, h: 0.3, fontSize: 10, color: MUTED, fontFace: FONT });
  };

  const bullets = (s: PptxGenJS.Slide, items: string[], x: number, y: number, w: number, h: number, color: string, size = 14) => {
    if (!items.length) return;
    s.addText(
      items.map((text) => ({ text: t(text), options: { bullet: { code: "25CF" }, color: INK, paraSpaceAfter: 8, breakLine: true } })),
      { x, y, w, h, fontSize: size, fontFace: FONT, valign: "top", color },
    );
  };

  const change = (now: number, before: number) => (before > 0 ? `${now >= before ? "+" : "−"}${Math.round(Math.abs(now / before - 1) * 100)}% vs last month` : "No data for last month");

  // 1. Title
  {
    const s = pptx.addSlide();
    s.background = { color: "EEF3FB" };
    s.addShape(pptx.ShapeType.ellipse, { x: 8.6, y: -1.4, w: 6, h: 6, fill: { color: "DCE7FB" }, line: { color: "DCE7FB" } });
    s.addShape(pptx.ShapeType.ellipse, { x: 10.4, y: 3.6, w: 4.5, h: 4.5, fill: { color: "D7F3F5" }, line: { color: "D7F3F5" } });
    s.addText(`Monthly money report · ${r.pocketName}`, { x: 0.8, y: 2.0, w: 8, h: 0.4, fontSize: 16, bold: true, color: BLUE, fontFace: FONT });
    s.addText(r.monthLabel, { x: 0.8, y: 2.5, w: 8, h: 1.2, fontSize: 54, bold: true, color: INK, fontFace: FONT });
    s.addText(r.partial ? `Month in progress, up to ${formatShortDate(r.periodEnd)}` : "The full month", { x: 0.8, y: 3.7, w: 8, h: 0.4, fontSize: 16, color: MUTED, fontFace: FONT });
    s.addShape(pptx.ShapeType.ellipse, { x: 9.6, y: 2.0, w: 2.6, h: 2.6, fill: { color: "FFFFFF" }, line: { color: scoreColor(r.score.total), width: 6 } });
    s.addText([
      { text: String(r.score.total), options: { fontSize: 54, bold: true, color: INK, breakLine: true } },
      { text: r.score.grade, options: { fontSize: 14, color: scoreColor(r.score.total), bold: true } },
    ], { x: 9.6, y: 2.0, w: 2.6, h: 2.6, align: "center", valign: "middle", fontFace: FONT });
    s.addText("Score out of 100", { x: 9.6, y: 4.7, w: 2.6, h: 0.3, fontSize: 11, color: MUTED, align: "center", fontFace: FONT });
  }

  // 2. Key numbers
  {
    const s = slide("The month in numbers", r.summary.kept >= 0 ? `You kept ${f(r.summary.kept)}` : `You spent ${f(-r.summary.kept)} more than you earned`);
    const w = 3.9;
    kpi(s, 0.6, 1.7, w, "Income", f(r.summary.income), change(r.summary.income, r.summary.prevIncome));
    kpi(s, 0.6 + w + 0.2, 1.7, w, "Spending", f(r.summary.spending), change(r.summary.spending, r.summary.prevSpending));
    kpi(s, 0.6 + 2 * (w + 0.2), 1.7, w, "Kept", f(r.summary.kept, B, true), r.summary.savingsRate == null ? "No income" : `${Math.round(r.summary.savingsRate * 100)}% of income · goal ${r.saving.saveGoalPct}%`, r.summary.kept < 0 ? RED : GREEN);
    kpi(s, 0.6, 3.25, w, "Net worth at month end", f(r.netWorth.end), `${f(r.netWorth.change, B, true)} over the month`);
    kpi(s, 0.6 + w + 0.2, 3.25, w, "Moved to savings & investment", f(r.saving.movedToSavings + r.saving.movedToInvestment));
    kpi(s, 0.6 + 2 * (w + 0.2), 3.25, w, "Debt repaid", f(r.debtTotals.repaid), r.debtTotals.owed > 0 ? `${f(r.debtTotals.owed)} still owed` : "Nothing owed");
    s.addText("What went well", { x: 0.6, y: 4.85, w: 6, h: 0.35, fontSize: 14, bold: true, color: INK, fontFace: FONT });
    bullets(s, r.wins.length ? r.wins.slice(0, 3) : ["Nothing stood out this month."], 0.6, 5.2, 6, 1.7, GREEN, 12);
    s.addText("Do next", { x: 6.9, y: 4.85, w: 6, h: 0.35, fontSize: 14, bold: true, color: INK, fontFace: FONT });
    bullets(s, r.actions.slice(0, 3), 6.9, 5.2, 5.9, 1.7, BLUE, 12);
  }

  // 3. Spending
  {
    const s = slide("Spending", r.categories[0] ? `${r.categories[0].name} took ${Math.round(r.categories[0].share * 100)}% of spending` : "No spending recorded");
    const cats = r.categories.slice(0, 8);
    if (cats.length) {
      s.addChart(
        pptx.ChartType.bar,
        [{ name: "Spending", labels: cats.map((c) => c.name).reverse(), values: cats.map((c) => Math.round(c.amount)).reverse() }],
        {
          x: 0.6,
          y: 1.6,
          w: 6.6,
          h: 5.2,
          barDir: "bar",
          chartColors: cats.map((c) => hex(c.color)).reverse(),
          catAxisLabelFontSize: 11,
          catAxisLabelFontFace: FONT,
          valAxisHidden: true,
          valGridLine: { style: "none" },
          showValue: true,
          dataLabelFontSize: 10,
          dataLabelFontFace: FONT,
          dataLabelFormatCode: "#,##0",
          showLegend: false,
          barGapWidthPct: 40,
        },
      );
    }
    s.addText("Biggest expenses", { x: 7.6, y: 1.6, w: 5.2, h: 0.35, fontSize: 14, bold: true, color: INK, fontFace: FONT });
    const rows: PptxGenJS.TableRow[] = r.topExpenses.slice(0, 7).map((e) => [
      { text: formatShortDate(e.date), options: { color: MUTED } },
      { text: e.description },
      { text: f(e.amount), options: { align: "right", bold: true } },
    ]);
    if (rows.length) s.addTable(rows, { x: 7.6, y: 2.0, w: 5.2, colW: [0.9, 2.7, 1.6], fontSize: 11, fontFace: FONT, color: INK, border: { type: "solid", color: LINE, pt: 0.75 }, rowH: 0.36 });
    const tr = r.tracking;
    s.addText(
      t(tr.untracked > 0 ? `${formatAmount(tr.untracked, B)} went untracked (${Math.round(tr.untrackedShare * 100)}% of spending).` : "Every expense was recorded."),
      { x: 7.6, y: 5.8, w: 5.2, h: 0.8, fontSize: 12, color: tr.untrackedShare > 0.05 ? RED : GREEN, fontFace: FONT, fill: { color: WASH }, margin: 10 },
    );
  }

  // 4. Budgets
  {
    const bt = r.budgetTotals;
    const s = slide("Budgets", r.budgets.length ? `${f(bt.actual)} spent of ${f(bt.planned)} planned` : "No budget this month");
    if (r.budgets.length) {
      const w = 2.9;
      kpi(s, 0.6, 1.6, w, "Planned", f(bt.planned));
      kpi(s, 0.6 + (w + 0.2), 1.6, w, "Spent", f(bt.actual));
      kpi(s, 0.6 + 2 * (w + 0.2), 1.6, w, "Over plan", f(bt.over), `${bt.linesOver} of ${bt.linesTotal} lines`, bt.over > 0 ? RED : INK);
      kpi(s, 0.6 + 3 * (w + 0.2), 1.6, w, "Unplanned", f(bt.unplanned), undefined, bt.unplanned > 0 ? AMBER : INK);
      const header: PptxGenJS.TableRow = ["Budget", "Line", "Planned", "Real", "Difference"].map((h, i) => ({
        text: h,
        options: { bold: true, color: MUTED, fontSize: 10, align: i >= 2 ? "right" : "left" },
      }));
      const rows: PptxGenJS.TableRow[] = [header];
      for (const b of r.budgets)
        for (const l of b.lines) {
          const d = l.planned - l.actual;
          rows.push([
            { text: b.platform, options: { color: MUTED } },
            { text: `${l.sub ? "    " : ""}${l.name}${l.unplanned ? " (unplanned)" : ""}`, options: { color: l.unplanned ? AMBER : l.sub ? MUTED : INK, bold: !l.sub } },
            { text: f(l.planned, b.currency), options: { align: "right" } },
            { text: f(l.actual, b.currency), options: { align: "right", bold: true } },
            { text: l.fromLimit ? "–" : d < 0 ? `${f(-d, b.currency)} over` : `${f(d, b.currency)} left`, options: { align: "right", color: d < 0 && !l.fromLimit ? RED : MUTED } },
          ]);
        }
      s.addTable(rows.slice(0, 13), {
        x: 0.6,
        y: 3.15,
        w: 12.1,
        colW: [2.2, 3.7, 2.0, 2.0, 2.2],
        fontSize: 11,
        fontFace: FONT,
        color: INK,
        rowH: 0.3,
        border: { type: "solid", color: LINE, pt: 0.75 },
        autoPage: true,
        autoPageRepeatHeader: true,
        autoPageSlideStartY: 1.6,
      });
    } else {
      s.addText("Plan next month with one budget per platform you spend from.", { x: 0.6, y: 1.8, w: 12, h: 0.5, fontSize: 16, color: MUTED, fontFace: FONT });
    }
  }

  // 5. Debts
  {
    const dt = r.debtTotals;
    const s = slide("Debts", dt.owed > 0 ? `${f(dt.owed)} still owed · ${f(dt.repaid)} repaid this month` : dt.owedToYou > 0 ? `${f(dt.owedToYou)} owed to you` : "No open debts");
    if (r.debts.length) {
      const rows: PptxGenJS.TableRow[] = [
        ["With", "Direction", "Paid this month", "Left", "Status"].map((h, i) => ({ text: h, options: { bold: true, color: MUTED, fontSize: 10, align: i >= 2 && i <= 3 ? "right" : "left" } })),
        ...r.debts.map((d): PptxGenJS.TableRow => [
          { text: d.counterparty, options: { bold: true } },
          { text: d.direction === "borrowed" ? "You owe" : "Owes you", options: { color: MUTED } },
          { text: f(d.paidThisMonth, d.currency), options: { align: "right" } },
          { text: f(d.remaining, d.currency), options: { align: "right", bold: true } },
          {
            text:
              d.status === "behind"
                ? `Behind by ${f(d.behind, d.currency)}`
                : `${d.status[0].toUpperCase()}${d.status.slice(1)}${d.next && d.status !== "settled" ? ` · next ${f(d.next.amount, d.currency)} on ${formatShortDate(d.next.date)}` : ""}`,
            options: { color: d.status === "behind" ? RED : d.status === "no plan" ? MUTED : GREEN },
          },
        ]),
      ];
      s.addTable(rows, { x: 0.6, y: 1.7, w: 12.1, colW: [2.4, 1.6, 2.2, 2.2, 3.7], fontSize: 12, fontFace: FONT, color: INK, rowH: 0.42, border: { type: "solid", color: LINE, pt: 0.75 } });
    } else {
      s.addText("Nothing borrowed or lent this month.", { x: 0.6, y: 1.8, w: 12, h: 0.5, fontSize: 16, color: MUTED, fontFace: FONT });
    }
  }

  // 6. Saving and net worth
  {
    const sv = r.saving;
    const s = slide("Saving", sv.emergencyMonths == null ? "Your safety net" : `Savings cover ${sv.emergencyMonths.toFixed(1)} of ${sv.emergencyGoalMonths} months`);
    const w = 2.9;
    kpi(s, 0.6, 1.6, w, "Moved to savings", f(sv.movedToSavings));
    kpi(s, 0.6 + (w + 0.2), 1.6, w, "Moved to investment", f(sv.movedToInvestment));
    kpi(s, 0.6 + 2 * (w + 0.2), 1.6, w, "Savings balance", f(sv.savingsBalance));
    kpi(s, 0.6 + 3 * (w + 0.2), 1.6, w, "Investment balance", f(sv.investmentBalance));
    const pl = r.netWorth.platforms.filter((p) => p.endInBase > 0);
    if (pl.length) {
      s.addText("Where the money is at month end", { x: 0.6, y: 3.2, w: 6, h: 0.35, fontSize: 14, bold: true, color: INK, fontFace: FONT });
      s.addChart(pptx.ChartType.doughnut, [{ name: "Balance", labels: pl.map((p) => p.name), values: pl.map((p) => Math.round(p.endInBase)) }], {
        x: 0.6,
        y: 3.55,
        w: 5.6,
        h: 3.3,
        holeSize: 58,
        chartColors: pl.map((p) => hex(p.color)),
        showLegend: true,
        legendPos: "r",
        legendFontSize: 11,
        legendFontFace: FONT,
        showPercent: true,
        dataLabelColor: "FFFFFF",
        dataLabelFontSize: 10,
      });
    }
    const rows: PptxGenJS.TableRow[] = [
      ["Platform", "Start", "End"].map((h, i) => ({ text: h, options: { bold: true, color: MUTED, fontSize: 10, align: i ? "right" : "left" } })),
      ...r.netWorth.platforms.map((p): PptxGenJS.TableRow => [
        { text: p.name },
        { text: f(p.start, p.currency), options: { align: "right", color: MUTED } },
        { text: f(p.end, p.currency), options: { align: "right", bold: true } },
      ]),
      [{ text: "Total", options: { bold: true } }, { text: f(r.netWorth.start), options: { align: "right", bold: true } }, { text: f(r.netWorth.end), options: { align: "right", bold: true, color: BLUE } }],
    ];
    s.addTable(rows, { x: 6.8, y: 3.2, w: 5.9, colW: [2.3, 1.8, 1.8], fontSize: 11, fontFace: FONT, color: INK, rowH: 0.32, border: { type: "solid", color: LINE, pt: 0.75 } });
  }

  // 7. Evaluation
  {
    const s = slide("Evaluation", `${r.score.total}/100: ${r.score.grade.toLowerCase()}`);
    s.addChart(
      pptx.ChartType.bar,
      [{ name: "Score", labels: r.score.parts.map((p) => p.label).reverse(), values: r.score.parts.map((p) => p.score).reverse() }],
      {
        x: 0.6,
        y: 1.6,
        w: 5.6,
        h: 4.6,
        barDir: "bar",
        chartColors: r.score.parts.map((p) => scoreColor(p.score)).reverse(),
        valAxisMinVal: 0,
        valAxisMaxVal: 100,
        valAxisHidden: true,
        valGridLine: { style: "none" },
        catAxisLabelFontSize: 12,
        catAxisLabelFontFace: FONT,
        showValue: true,
        dataLabelFontSize: 11,
        showLegend: false,
        barGapWidthPct: 45,
      },
    );
    s.addText(
      r.score.parts.map((p) => ({ text: t(`${p.label} (${p.weight}%): `), options: { bold: true, color: INK } })).flatMap((head, i) => [
        head,
        { text: t(r.score.parts[i].detail), options: { color: MUTED, breakLine: true, paraSpaceAfter: 10 } },
      ]),
      { x: 6.6, y: 1.7, w: 6.1, h: 4.6, fontSize: 13, fontFace: FONT, valign: "top" },
    );
    s.addText("Budgeting suggestions from your own data, not financial or investment advice.", { x: 0.6, y: 6.5, w: 12, h: 0.3, fontSize: 9, color: MUTED, fontFace: FONT });
  }

  // 8. Next month
  {
    const s = slide("Next month", "Your plan to manage money better");
    bullets(s, r.actions, 0.6, 1.7, 12.1, 5.0, BLUE, 16);
  }

  const out = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}
