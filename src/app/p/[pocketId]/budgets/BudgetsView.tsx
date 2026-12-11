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
});

export function BudgetsView({
  pocket,
  month,
  budgets,
  previous,
}: {
  pocket: PocketContext;
  month: string;
  budgets: BudgetSummary[];
  previous: BudgetSummary[];
}) {
  const s = useStyles();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [platformId, setPlatformId] = useState("");
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const used = new Set(budgets.map((b) => b.platformId));
  const free = pocket.platforms.filter((p) => !p.archived && !used.has(p.id));
  const selected = platformId || free[0]?.id || "";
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
            const status = meterStatus(b.actual, b.planned);
            const left = b.planned - b.actual;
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
                    </Text>
                  </div>
                  <Meter used={b.actual} limit={b.planned} label={`${p?.name} budget used`} />
                  <div className={s.figures}>
                    <Text size={200}>
                      Spent <Amount value={b.actual} currency={cur} size={200} weight="semibold" /> of{" "}
                      <Amount value={b.planned} currency={cur} size={200} />
                    </Text>
                    <Text size={200} className={status === "over" ? s.over : undefined}>
                      {left >= 0 ? `${formatAmount(left, cur)} left to pay` : `${formatAmount(-left, cur)} over plan`}
                    </Text>
                    {p && (
                      <Text size={200}>
                        Platform holds <span className="num">{formatAmount(p.balance, p.currency)}</span>
                        {left > 0 && p.balance < left ? " — not enough for the rest" : ""}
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
