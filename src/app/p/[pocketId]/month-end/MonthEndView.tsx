"use client";

import { Badge, Button, Field, Input, makeStyles, MessageBar, MessageBarBody, mergeClasses, Spinner, Text, tokens } from "@fluentui/react-components";
import { CheckmarkCircle20Regular, CheckmarkStarburst20Regular } from "@fluentui/react-icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fixMonthBalances } from "@/app/actions/pocket";
import { MonthPicker } from "@/components/MonthPicker";
import { EmptyState, PageHeader, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatDay, formatMonth, formatShortDate } from "@/lib/dates";
import type { FixRow, MonthClosing } from "@/lib/monthEnd";
import { formatAmount, parseAmount, toBase } from "@/lib/money";
import { PLATFORM_KIND_LABEL } from "@/lib/types";

const useStyles = makeStyles({
  stack: { display: "flex", flexDirection: "column", gap: "16px", maxWidth: "880px" },
  intro: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr)",
    alignItems: "center",
    gap: "12px",
    padding: "12px 0",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    "@media (max-width: 720px)": { gridTemplateColumns: "minmax(0, 1fr) auto", rowGap: "8px" },
  },
  head: { paddingTop: 0, "@media (max-width: 720px)": { display: "none" } },
  name: { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
  swatch: { width: "10px", height: "10px", borderRadius: "50%", flexShrink: 0 },
  col: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  right: { textAlign: "right", "@media (max-width: 720px)": { textAlign: "left" } },
  muted: { color: tokens.colorNeutralForeground3 },
  minus: { color: tokens.colorPaletteRedForeground1 },
  plus: { color: tokens.colorPaletteGreenForeground1 },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  input: { display: "flex", gap: "4px", alignItems: "center", minWidth: 0, "@media (max-width: 720px)": { gridColumn: "1 / -1" } },
  field: { minWidth: 0, flex: 1, width: "100%" },
  correction: { "@media (max-width: 720px)": { gridColumn: "1 / -1", textAlign: "left" } },
  total: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingTop: "16px",
  },
  history: { display: "flex", justifyContent: "space-between", gap: "12px", padding: "10px 0", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
});

export function MonthEndView({
  pocket,
  month,
  fixedOn,
  closing,
  rows,
  history,
}: {
  pocket: PocketContext;
  month: string;
  fixedOn: string;
  closing: { fixedOn: string; note: string | null } | null;
  rows: FixRow[];
  history: MonthClosing[];
}) {
  const s = useStyles();
  const router = useRouter();
  const { run, pending } = useRun();
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.platformId, r.counted == null ? "" : String(r.counted)])),
  );
  const future = fixedOn < month;

  const diffs = rows.map((r) => {
    const v = parseAmount(values[r.platformId] ?? "");
    return { row: r, counted: v, diff: v == null ? null : Math.round((v - r.expected) * 100) / 100 };
  });
  const inBase = (v: number, c: string) => toBase(v, c, pocket.baseCurrency, pocket.rates) ?? 0;
  const entered = diffs.filter((d) => d.diff != null);
  const untracked = entered.reduce((a, d) => a + (d.diff! < 0 ? inBase(-d.diff!, byId.get(d.row.platformId)!.currency) : 0), 0);
  const found = entered.reduce((a, d) => a + (d.diff! > 0 ? inBase(d.diff!, byId.get(d.row.platformId)!.currency) : 0), 0);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    void run(() => fixMonthBalances(pocket.id, fd), closing ? "Balances fixed again" : "Balances fixed").then((ok) => ok && router.refresh());
  };

  return (
    <>
      <PageHeader
        title="Month-end fix"
        description="Once a month, enter what each platform really holds. Whatever you forgot to record becomes one correction per platform, so next month starts from true balances."
      />
      <div className={s.stack}>
        <div className={s.intro}>
          <MonthPicker month={month} />
          {closing ? (
            <Badge appearance="tint" color="success" icon={<CheckmarkCircle20Regular />}>
              Fixed on {formatShortDate(closing.fixedOn)}
            </Badge>
          ) : (
            <Badge appearance="tint" color="warning">
              Not fixed yet
            </Badge>
          )}
        </div>

        {future ? (
          <Surface>
            <EmptyState>{formatMonth(month)} hasn&apos;t started yet. Fix a month once it&apos;s ending.</EmptyState>
          </Surface>
        ) : rows.length === 0 ? (
          <Surface>
            <EmptyState>Add a platform first.</EmptyState>
          </Surface>
        ) : (
          <Surface title={`Real balances on ${formatDay(fixedOn)}`}>
            <form onSubmit={submit}>
              <input type="hidden" name="month" value={month} />
              <input type="hidden" name="date" value={fixedOn} />
              {closing && (
                <MessageBar intent="info" style={{ marginBottom: 12 }}>
                  <MessageBarBody>
                    This month was already fixed. Saving again replaces that correction for every platform you fill in.
                  </MessageBarBody>
                </MessageBar>
              )}
              <div className={mergeClasses(s.row, s.head)}>
                <Text size={200} className={s.muted}>
                  Platform
                </Text>
                <Text size={200} className={mergeClasses(s.muted, s.right)}>
                  The app expects
                </Text>
                <Text size={200} className={s.muted}>
                  You really have
                </Text>
                <Text size={200} className={mergeClasses(s.muted, s.right)}>
                  Correction
                </Text>
              </div>
              {diffs.map(({ row, diff }) => {
                const p = byId.get(row.platformId)!;
                const unit = p.currency === "MGA" ? "Ar" : p.currency;
                return (
                  <div key={p.id} className={s.row}>
                    <div className={s.name}>
                      <span className={s.swatch} style={{ background: p.color ?? tokens.colorNeutralStroke1 }} aria-hidden />
                      <div className={s.col}>
                        <Text weight="semibold" truncate wrap={false}>
                          {p.name}
                        </Text>
                        <Text size={200} className={s.muted}>
                          {PLATFORM_KIND_LABEL[p.kind]}
                        </Text>
                      </div>
                    </div>
                    <Text className={mergeClasses("num", s.right)}>{formatAmount(row.expected, p.currency)}</Text>
                    <div className={s.input}>
                      <Input
                        name={`counted:${p.id}`}
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`Real balance of ${p.name}`}
                        placeholder="Skip"
                        value={values[p.id] ?? ""}
                        onChange={(_, d) => setValues((v) => ({ ...v, [p.id]: d.value }))}
                        contentAfter={<Text size={200}>{unit}</Text>}
                        className={mergeClasses("num", s.field)}
                      />
                      <Button
                        appearance="subtle"
                        icon={<CheckmarkStarburst20Regular />}
                        aria-label={`${p.name} matches the app`}
                        title="Matches the app"
                        onClick={() => setValues((v) => ({ ...v, [p.id]: String(Math.round(row.expected * 100) / 100) }))}
                      />
                    </div>
                    <Text
                      className={mergeClasses("num", s.right, s.correction, diff == null ? s.muted : diff < 0 ? s.minus : diff > 0 ? s.plus : s.ok)}
                      weight={diff ? "semibold" : "regular"}
                    >
                      {diff == null ? "—" : diff === 0 ? "Matches" : `${formatAmount(diff, p.currency, { sign: true })} ${diff < 0 ? "untracked" : "found"}`}
                    </Text>
                  </div>
                );
              })}
              <Field label="Note" style={{ marginTop: 16 }}>
                <Input name="note" placeholder="Optional, e.g. forgot market and taxi receipts" defaultValue={closing?.note ?? ""} />
              </Field>
              <div className={s.total}>
                <Text>
                  {entered.length === 0 ? (
                    <span className={s.muted}>Fill in the platforms you checked. Empty ones are left as they are.</span>
                  ) : (
                    <>
                      Untracked spending <b className={mergeClasses("num", s.minus)}>{formatAmount(-untracked, pocket.baseCurrency)}</b>
                      {found > 0 && (
                        <>
                          {" "}
                          · money not recorded <b className={mergeClasses("num", s.plus)}>{formatAmount(found, pocket.baseCurrency, { sign: true })}</b>
                        </>
                      )}
                    </>
                  )}
                </Text>
                {pocket.canEdit && (
                  <Button type="submit" appearance="primary" disabled={pending || entered.length === 0} icon={pending ? <Spinner size="tiny" /> : undefined}>
                    {closing ? "Fix again" : "Fix balances"}
                  </Button>
                )}
              </div>
            </form>
          </Surface>
        )}

        <Surface title="Past fixes">
          {history.length === 0 ? (
            <Text className={s.muted}>No month fixed yet. Untracked money per month will show here, so you can see if you track better over time.</Text>
          ) : (
            history.map((h) => (
              <div key={h.month} className={s.history}>
                <div className={s.col}>
                  <Text weight="semibold">{formatMonth(h.month)}</Text>
                  <Text size={200} className={s.muted}>
                    Fixed on {formatShortDate(h.fixedOn)}
                    {h.note ? ` · ${h.note}` : ""}
                  </Text>
                </div>
                <Text className={mergeClasses("num", h.untrackedInBase > 0 ? s.minus : s.ok)} weight="semibold">
                  {h.untrackedInBase > 0 ? `${formatAmount(-h.untrackedInBase, pocket.baseCurrency)} untracked` : "Nothing missing"}
                </Text>
              </div>
            ))
          )}
        </Surface>
      </div>
    </>
  );
}
