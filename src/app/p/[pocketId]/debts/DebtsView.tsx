"use client";

import { ClientTabList } from "@/components/ClientTabList";
import {
  Badge,
  Button,
  Checkbox,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Radio,
  RadioGroup,
  Tab,
  Text,
  Textarea,
  tokens,
} from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import {
  Add20Regular,
  ArrowUndo20Regular,
  Checkmark20Regular,
  ChevronDown20Regular,
  ChevronUp20Regular,
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  Payment20Regular,
} from "@fluentui/react-icons";
import { useEffect, useMemo, useState } from "react";
import { createDebt, deleteDebt, deleteTransaction, recordDebtPayment, setDebtClosed, updateDebt } from "@/app/actions/pocket";
import { Meter } from "@/components/Meter";
import { Amount, AmountField, CategorySelect, DateField, EmptyState, FormDialog, FormGrid, PageHeader, PlatformSelect, Surface, useRun } from "@/components/ui";
import type { BudgetItemOption } from "@/components/TransactionDialog";
import type { PocketContext } from "@/lib/data";
import { formatDate, formatShortDate, monthEnd, todayISO } from "@/lib/dates";
import { buildSchedule, planInstallments, REPAY_METHOD_LABEL, type RepayMethod, type RepayPlan, type Schedule } from "@/lib/debtSchedule";
import { COMMON_CURRENCIES, formatAmount, parseAmount, toBase } from "@/lib/money";
import type { TxKind } from "@/lib/types";

export type DebtRow = {
  id: string;
  direction: "borrowed" | "lent";
  counterparty: string;
  principal: number;
  currency: string;
  startedOn: string;
  dueOn: string | null;
  note: string | null;
  closed: boolean;
  budgetItemId: string | null;
  budgetItemLabel: string | null;
  repayPlatformId: string | null;
  plan: RepayPlan;
  settled: number;
  remaining: number;
  movements: { id: string; platformId: string | null; kind: TxKind; amount: number; debtAmount: number | null; occurredOn: string; description: string | null }[];
};

const useStyles = makeStyles({
  totals: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "12px",
    marginBottom: "16px",
  },
  tabs: { marginBottom: "12px" },
  list: { display: "grid", gap: "12px" },
  head: { display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "8px 12px" },
  title: { display: "flex", flexDirection: "column", gap: "4px", minWidth: 0, flex: "1 1 220px" },
  line: { display: "flex", flexWrap: "wrap", gap: "4px 16px", color: tokens.colorNeutralForeground3 },
  meter: { margin: "12px 0 8px" },
  status: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px 16px" },
  statusText: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 12px" },
  actions: { display: "flex", gap: "8px", alignItems: "center" },
  details: {
    marginTop: "12px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    paddingTop: "12px",
    display: "grid",
    gap: "16px",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
  },
  sectionTitle: { marginBottom: "6px", display: "block" },
  row: { display: "flex", alignItems: "center", gap: "10px", minHeight: "32px" },
  date: { width: "72px", flexShrink: 0 },
  grow: { flex: 1, minWidth: 0 },
  right: { textAlign: "right", whiteSpace: "nowrap" },
  muted: { color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1 },
  good: { color: tokens.colorPaletteGreenForeground1 },
  preview: {
    padding: "10px 14px",
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: "rgba(36, 96, 232, 0.07)",
    color: tokens.colorNeutralForeground2,
  },
});

const ACCOUNT_FOR: Partial<Record<TxKind, string>> = {
  debt_received: "Borrowed",
  debt_given: "Lent",
  expense: "Paid an expense for you",
  debt_repaid: "Payment",
  debt_collected: "Paid back",
};

function scheduleFor(d: DebtRow, today: string): Schedule | null {
  return d.plan.method === "flexible" ? null : buildSchedule(d.principal, d.plan, d.settled, today);
}

/** "300 000 Ar each month from 15 Dec 2026" */
function planSummary(d: Pick<DebtRow, "plan" | "principal" | "currency">, schedule: Schedule | null): string | null {
  if (!schedule || !d.plan.start || !schedule.perMonth) return null;
  const per = formatAmount(schedule.perMonth, d.currency);
  const how = d.plan.method === "percent" ? `${per} (${d.plan.percent}%)` : per;
  return `${how} each month from ${formatDate(d.plan.start)}`;
}

export function DebtsView({
  pocket,
  debts,
  budgetItems,
  payId,
}: {
  pocket: PocketContext;
  debts: DebtRow[];
  budgetItems: BudgetItemOption[];
  payId?: string | null;
}) {
  const s = useStyles();
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<DebtRow | null>(null);
  const [paying, setPaying] = useState<DebtRow | null>(null);
  // Opened from a budget's or a notification's "Pay" link: open that debt's payment dialog once the page
  // is on screen (dialogs render in a portal, so opening one during the first render breaks hydration).
  useEffect(() => {
    if (!pocket.canEdit || !payId) return;
    const debt = debts.find((d) => d.id === payId && !d.closed);
    if (debt) queueMicrotask(() => setPaying(debt));
    // Only on arrival: later refreshes of `debts` must not reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payId]);
  const today = todayISO();
  const mEnd = monthEnd(today);

  const open = debts.filter((d) => !d.closed);
  const list = tab === "open" ? open : debts.filter((d) => d.closed);
  const inBase = (v: number, c: string) => toBase(v, c, pocket.baseCurrency, pocket.rates) ?? 0;
  const sum = (dir: "borrowed" | "lent") => open.filter((d) => d.direction === dir).reduce((a, d) => a + inBase(Math.max(d.remaining, 0), d.currency), 0);

  // What you have to pay by the end of this month (late amounts included).
  const dueThisMonth = open
    .filter((d) => d.direction === "borrowed")
    .reduce((a, d) => {
      const sch = scheduleFor(d, today);
      if (sch) {
        const due = sch.installments.filter((i) => i.date <= mEnd).reduce((x, i) => x + (i.amount - i.paid), 0);
        return a + inBase(due, d.currency);
      }
      return d.dueOn && d.dueOn <= mEnd ? a + inBase(Math.max(d.remaining, 0), d.currency) : a;
    }, 0);

  return (
    <>
      <PageHeader
        title="Debts"
        description="What you owe and what others owe you, with a repayment plan and every payment."
        actions={
          pocket.canEdit && (
            <Button appearance="primary" icon={<Add20Regular />} onClick={() => setCreating(true)}>
              Add debt
            </Button>
          )
        }
      />
      <div className={s.totals}>
        <Surface>
          <Text size={200} className={s.muted} block>
            You owe
          </Text>
          <Amount value={sum("borrowed")} currency={pocket.baseCurrency} size={600} weight="semibold" />
        </Surface>
        <Surface>
          <Text size={200} className={s.muted} block>
            To pay by {formatShortDate(mEnd)}
          </Text>
          <Amount value={dueThisMonth} currency={pocket.baseCurrency} size={600} weight="semibold" />
        </Surface>
        <Surface>
          <Text size={200} className={s.muted} block>
            Owed to you
          </Text>
          <Amount value={sum("lent")} currency={pocket.baseCurrency} size={600} weight="semibold" />
        </Surface>
      </div>
      <ClientTabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as "open" | "closed")} className={s.tabs}>
        <Tab value="open">Open ({open.length})</Tab>
        <Tab value="closed">Settled</Tab>
      </ClientTabList>

      {list.length === 0 ? (
        <Surface>
          <EmptyState>{tab === "open" ? "No open debts. Add one when you borrow or lend money." : "No settled debts yet."}</EmptyState>
        </Surface>
      ) : (
        <div className={s.list}>
          {list.map((d) => (
            <DebtCard key={d.id} pocket={pocket} debt={d} today={today} onPay={() => setPaying(d)} onEdit={() => setEditing(d)} />
          ))}
        </div>
      )}

      {creating && <NewDebtDialog pocket={pocket} budgetItems={budgetItems} onClose={() => setCreating(false)} />}
      {editing && <EditDebtDialog key={editing.id} pocket={pocket} debt={editing} budgetItems={budgetItems} onClose={() => setEditing(null)} />}
      {paying && <DebtPaymentDialog key={paying.id} pocket={pocket} debt={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function DebtCard({ pocket, debt: d, today, onPay, onEdit }: { pocket: PocketContext; debt: DebtRow; today: string; onPay: () => void; onEdit: () => void }) {
  const s = useStyles();
  const { run } = useRun();
  const [showDetails, setShowDetails] = useState(false);
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const schedule = scheduleFor(d, today);
  const left = Math.max(d.remaining, 0);
  const borrowed = d.direction === "borrowed";
  const lateFlexible = !schedule && !d.closed && d.dueOn && d.dueOn < today && left > 0;
  const summary = planSummary(d, schedule);

  // Payment history with what was left after each payment.
  const history = useMemo(() => withRunningRest(d.principal, d.movements), [d.movements, d.principal]);
  const payments = history.filter((h) => h.isPayment);

  return (
    <Surface>
      <div className={s.head}>
        <div className={s.title}>
          <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Badge appearance="tint" color={borrowed ? "warning" : "informative"}>
              {borrowed ? "You owe" : "Owes you"}
            </Badge>
            <Text weight="semibold" size={400}>
              {d.counterparty}
            </Text>
          </span>
          <span className={s.line}>
            <Text size={200}>Since {formatDate(d.startedOn)}</Text>
            {summary && <Text size={200}>{summary}</Text>}
            {!schedule && d.dueOn && (
              <Text size={200} className={lateFlexible ? s.late : undefined}>
                {lateFlexible ? "Overdue since" : "Due"} {formatDate(d.dueOn)}
              </Text>
            )}
            {d.repayPlatformId && byId.get(d.repayPlatformId) && (
              <Text size={200}>
                {borrowed ? "Paid from" : "Paid back to"} {byId.get(d.repayPlatformId)!.name}
              </Text>
            )}
            {d.budgetItemLabel && <Text size={200}>Paid for: {d.budgetItemLabel}</Text>}
          </span>
          {d.note && <Text size={200}>{d.note}</Text>}
        </div>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
          <div className={s.right}>
            <Amount value={left} currency={d.currency} size={500} weight="semibold" />
            <Text size={200} className={s.muted} block>
              left of {formatAmount(d.principal, d.currency)}
            </Text>
          </div>
          {pocket.canEdit && (
            <Menu positioning="below-end">
              <MenuTrigger disableButtonEnhancement>
                <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label={`Actions for debt with ${d.counterparty}`} />
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  <MenuItem icon={<Edit20Regular />} onClick={onEdit}>
                    Edit debt and plan
                  </MenuItem>
                  <MenuItem
                    icon={d.closed ? <ArrowUndo20Regular /> : <Checkmark20Regular />}
                    onClick={() => run(() => setDebtClosed(pocket.id, d.id, !d.closed), d.closed ? "Reopened" : "Marked settled")}
                  >
                    {d.closed ? "Reopen" : "Mark settled"}
                  </MenuItem>
                  <MenuDivider />
                  <MenuItem
                    icon={<Delete20Regular />}
                    onClick={() =>
                      confirm(`Delete the debt with ${d.counterparty} and all its payments? Platform balances change back.`) &&
                      run(() => deleteDebt(pocket.id, d.id), "Debt deleted")
                    }
                  >
                    Delete
                  </MenuItem>
                </MenuList>
              </MenuPopover>
            </Menu>
          )}
        </div>
      </div>

      <div className={s.meter}>
        <Meter used={d.settled} limit={d.principal} goal label={`${d.counterparty}: paid back so far`} />
      </div>

      <div className={s.status}>
        <span className={s.statusText}>
          <Text size={200} className={s.muted}>
            {Math.round((Math.min(d.settled, d.principal) / d.principal) * 100)}% paid back
          </Text>
          {!d.closed && schedule?.next && (
            <Text size={200}>
              Next: <strong className="num">{formatAmount(schedule.next.amount, d.currency)}</strong> on {formatDate(schedule.next.date)}
            </Text>
          )}
          {!d.closed && schedule && schedule.behind > 0 && (
            <Text size={200} weight="semibold" className={s.late}>
              Behind by {formatAmount(schedule.behind, d.currency)}
            </Text>
          )}
          {!d.closed && schedule && schedule.behind === 0 && schedule.ahead > 0 && (
            <Text size={200} weight="semibold" className={s.good}>
              Ahead by {formatAmount(schedule.ahead, d.currency)}
            </Text>
          )}
          {!d.closed && schedule && schedule.behind === 0 && schedule.ahead === 0 && left > 0 && (
            <Text size={200} className={s.good}>
              On track
            </Text>
          )}
          {!d.closed && schedule?.lastDate && left > 0 && (
            <Text size={200} className={s.muted}>
              Paid off {formatDate(schedule.lastDate)}
            </Text>
          )}
        </span>
        <span className={s.actions}>
          {(payments.length > 0 || schedule) && (
            <Button
              appearance="subtle"
              size="small"
              icon={showDetails ? <ChevronUp20Regular /> : <ChevronDown20Regular />}
              iconPosition="after"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((v) => !v)}
            >
              {showDetails ? "Hide details" : schedule ? "Schedule and payments" : `Payments (${payments.length})`}
            </Button>
          )}
          {pocket.canEdit && !d.closed && left > 0 && (
            <Button size="small" appearance="primary" icon={<Payment20Regular />} onClick={onPay}>
              {borrowed ? "Record payment" : "Record money back"}
            </Button>
          )}
        </span>
      </div>

      {showDetails && (
        <div className={s.details}>
          {schedule && (
            <section aria-label="Repayment schedule">
              <Text weight="semibold" size={300} className={s.sectionTitle}>
                Schedule
              </Text>
              {schedule.installments.map((i) => (
                <div key={i.n} className={s.row}>
                  <Text size={200} className={mergeClasses("num", s.muted, s.date)}>
                    {formatShortDate(i.date)}
                  </Text>
                  <Text size={200} className={mergeClasses("num", s.grow)}>
                    {formatAmount(i.amount, d.currency)}
                    {i.status === "partial" && <span className={s.muted}> · {formatAmount(i.paid, d.currency)} paid</span>}
                  </Text>
                  <InstallmentBadge status={i.status} />
                </div>
              ))}
            </section>
          )}
          <section aria-label="Payments">
            <Text weight="semibold" size={300} className={s.sectionTitle}>
              Payments
            </Text>
            {history.length === 0 && (
              <Text size={200} className={s.muted}>
                No payments yet.
              </Text>
            )}
            {history.map((m) => {
              const p = m.platformId ? byId.get(m.platformId) : null;
              const label = ACCOUNT_FOR[m.kind] ?? m.kind;
              return (
                <div key={m.id} className={s.row}>
                  <Text size={200} className={mergeClasses("num", s.muted, s.date)}>
                    {formatShortDate(m.occurredOn)}
                  </Text>
                  <span className={s.grow}>
                    <Text size={200} block>
                      {label}
                      {p ? ` · ${p.name}` : m.isPayment ? " · not on a balance" : ""}
                    </Text>
                    {m.restAfter != null && (
                      <Text size={100} className={s.muted} block>
                        {formatAmount(m.restAfter, d.currency)} left after
                      </Text>
                    )}
                  </span>
                  <Amount
                    value={m.isPayment ? m.debtAmount ?? Math.abs(m.amount) : Math.abs(m.amount)}
                    currency={m.isPayment ? d.currency : p?.currency ?? d.currency}
                    size={200}
                  />
                  {pocket.canEdit && (
                    <Button
                      appearance="subtle"
                      size="small"
                      icon={<Delete20Regular />}
                      aria-label={`Delete ${label.toLowerCase()} of ${formatShortDate(m.occurredOn)}`}
                      onClick={() =>
                        confirm(m.isPayment ? "Delete this payment? What's left on the debt goes back up." : "Delete this entry? Balances change back.") &&
                        run(() => deleteTransaction(pocket.id, m.id), "Deleted")
                      }
                    />
                  )}
                </div>
              );
            })}
          </section>
        </div>
      )}
    </Surface>
  );
}

/** Each movement, and for payments what was left on the debt right after. */
function withRunningRest(principal: number, movements: DebtRow["movements"]) {
  const out: (DebtRow["movements"][number] & { isPayment: boolean; restAfter: number | null })[] = [];
  let rest = principal;
  for (const m of movements) {
    const isPayment = m.kind === "debt_repaid" || m.kind === "debt_collected";
    if (isPayment) rest -= m.debtAmount ?? Math.abs(m.amount);
    out.push({ ...m, isPayment, restAfter: isPayment ? Math.max(rest, 0) : null });
  }
  return out;
}

function InstallmentBadge({ status }: { status: Schedule["installments"][number]["status"] }) {
  const map = {
    paid: { color: "success", text: "Paid" },
    partial: { color: "warning", text: "Part paid" },
    late: { color: "danger", text: "Late" },
    due: { color: "warning", text: "Due today" },
    upcoming: { color: "informative", text: "Upcoming" },
  } as const;
  const m = map[status];
  return (
    <Badge appearance="tint" size="small" color={m.color}>
      {m.text}
    </Badge>
  );
}

function BudgetLinkSelect({ budgetItems, currentId, currentLabel }: { budgetItems: BudgetItemOption[]; currentId?: string | null; currentLabel?: string | null }) {
  const hasCurrent = currentId && !budgetItems.some((b) => b.id === currentId);
  return (
    <Field label="Paid for (budget line)" hint="Optional. Lines from this month's budgets.">
      <Select name="budgetItemId" defaultValue={currentId ?? ""}>
        <option value="">Not linked</option>
        {hasCurrent && <option value={currentId!}>{currentLabel ?? "Current link"}</option>}
        {budgetItems.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Repayment method and its settings, with a live preview of the schedule. */
function RepayPlanFields({
  principal,
  currency,
  direction,
  defaults,
  defaultDueOn,
  platforms,
  defaultPlatformId,
}: {
  principal: number | null;
  currency: string;
  direction: "borrowed" | "lent";
  defaults?: RepayPlan;
  defaultDueOn?: string | null;
  platforms: PocketContext["platforms"];
  defaultPlatformId?: string | null;
}) {
  const s = useStyles();
  const [method, setMethod] = useState<RepayMethod>(defaults?.method ?? "flexible");
  const [amount, setAmount] = useState(defaults?.amount != null ? String(defaults.amount) : "");
  const [percent, setPercent] = useState(defaults?.percent != null ? String(defaults.percent) : "10");
  const [months, setMonths] = useState(defaults?.months != null ? String(defaults.months) : "6");
  const [start, setStart] = useState(defaults?.start ?? nextMonthSameDay());
  const unit = currency === "MGA" ? "Ar" : currency;

  const plan: RepayPlan = {
    method,
    amount: parseAmount(amount),
    percent: parseAmount(percent),
    months: Number(months) || null,
    start: start || null,
  };
  const preview = method !== "flexible" && principal && principal > 0 ? planInstallments(principal, plan) : [];
  const last = preview[preview.length - 1];
  const first = preview[0];
  const tooMuch = method === "fixed" && principal && plan.amount && plan.amount > principal;

  return (
    <>
      <Field label={direction === "borrowed" ? "How will you pay it back?" : "How will they pay you back?"}>
        <Select name="repayMethod" value={method} onChange={(_, d) => setMethod(d.value as RepayMethod)}>
          {(Object.keys(REPAY_METHOD_LABEL) as RepayMethod[]).map((m) => (
            <option key={m} value={m}>
              {REPAY_METHOD_LABEL[m]}
            </option>
          ))}
        </Select>
      </Field>
      {method === "flexible" ? (
        <Field label="Due date" hint="Optional. When it should be paid back in full.">
          <Input type="date" name="dueOn" defaultValue={defaultDueOn ?? ""} />
        </Field>
      ) : (
        <FormGrid>
          {method === "fixed" && (
            <Field label="Each month" required>
              <Input
                name="repayAmount"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(_, d) => setAmount(d.value)}
                contentAfter={<Text size={200} className={s.muted}>{unit}</Text>}
              />
            </Field>
          )}
          {method === "percent" && (
            <Field label="Of the total, each month" required>
              <Input
                name="repayPercent"
                inputMode="decimal"
                autoComplete="off"
                value={percent}
                onChange={(_, d) => setPercent(d.value)}
                contentAfter={<Text size={200} className={s.muted}>%</Text>}
              />
            </Field>
          )}
          {method === "installments" && (
            <Field label="Number of months" required>
              <Input name="repayMonths" type="number" min={1} max={600} step={1} value={months} onChange={(_, d) => setMonths(d.value)} />
            </Field>
          )}
          <Field label="First payment" required>
            <Input type="date" name="repayStart" value={start} onChange={(_, d) => setStart(d.value)} />
          </Field>
        </FormGrid>
      )}
      {method !== "flexible" && (
        <Text size={200} className={s.preview} role="status">
          {tooMuch
            ? "That's more than the whole debt."
            : !principal
              ? "Enter the amount to see the schedule."
              : preview.length && first && last
                ? preview.length === 1
                  ? `One payment of ${formatAmount(first.amount, currency)} on ${formatDate(first.date)}.`
                  : `${preview.length} payments of ${formatAmount(first.amount, currency)}${
                      last.amount !== first.amount ? ` (last one ${formatAmount(last.amount, currency)})` : ""
                    }, on the ${Number(first.date.slice(8))}${ordinal(Number(first.date.slice(8)))} of each month. Paid off ${formatDate(last.date)}.`
                : "Fill in the plan to see the schedule."}
        </Text>
      )}
      <PlatformSelect
        key={`repay-${currency}`}
        name="repayPlatformId"
        platforms={platforms.filter((p) => p.currency === currency)}
        label={direction === "borrowed" ? "Usually paid from" : "Usually paid back to"}
        required={false}
        allowNone
        noneLabel="Not set"
        defaultValue={defaultPlatformId ?? ""}
      />
      <Text size={200} className={s.muted} style={{ marginTop: -8 }}>
        {direction === "borrowed"
          ? "Payments due each month then appear in this platform's budget, and its balance after planned payments counts them."
          : "Suggested when you record money back."}
      </Text>
    </>
  );
}

function nextMonthSameDay() {
  const t = todayISO();
  const [y, m, d] = t.split("-").map(Number);
  const nm = m === 12 ? 1 : m + 1;
  const ny = m === 12 ? y + 1 : y;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function ordinal(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
}

/** Tracks the "principal" input of the dialog so the plan preview stays live. */
function usePrincipalWatcher(initial: number | null) {
  const [principal, setPrincipal] = useState<number | null>(initial);
  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    const t = e.target as HTMLInputElement;
    if (t.name === "principal") setPrincipal(parseAmount(t.value));
  };
  return { principal, onInput };
}

function NewDebtDialog({ pocket, budgetItems, onClose }: { pocket: PocketContext; budgetItems: BudgetItemOption[]; onClose: () => void }) {
  const [direction, setDirection] = useState<"borrowed" | "lent">("borrowed");
  const [currency, setCurrency] = useState(pocket.baseCurrency);
  const [addToBalance, setAddToBalance] = useState(true);
  const [paidExpense, setPaidExpense] = useState(false);
  const { principal, onInput } = usePrincipalWatcher(null);
  const platforms = pocket.platforms.filter((p) => p.currency === currency && !p.archived);
  const borrowed = direction === "borrowed";

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Add debt" submitLabel="Add debt" success="Debt added" onSubmit={(fd) => createDebt(pocket.id, fd)}>
      <div onInput={onInput} style={{ display: "contents" }}>
        <input type="hidden" name="direction" value={direction} />
        <RadioGroup layout="horizontal" value={direction} onChange={(_, d) => setDirection(d.value as "borrowed" | "lent")} aria-label="Direction">
          <Radio value="borrowed" label="I borrowed" />
          <Radio value="lent" label="I lent" />
        </RadioGroup>
        <Field label={borrowed ? "Borrowed from" : "Lent to"} required>
          <Input name="counterparty" autoFocus />
        </Field>
        <FormGrid>
          <AmountField name="principal" label="Amount" currency={currency} />
          <Field label="Currency" required>
            <Select name="currency" value={currency} onChange={(_, d) => setCurrency(d.value)}>
              {[...new Set([pocket.baseCurrency, ...pocket.platforms.map((p) => p.currency), ...COMMON_CURRENCIES])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <DateField name="startedOn" label="Date" />

        <Field
          hint={
            addToBalance
              ? borrowed
                ? "The money arrives on a platform, so its balance goes up."
                : "The money leaves a platform, so its balance goes down."
              : "Only the debt is recorded. Use this when the money was already spent or moved outside the app."
          }
        >
          <Checkbox name="addToBalance" checked={addToBalance} onChange={(_, d) => setAddToBalance(!!d.checked)} label={borrowed ? "Add to balance" : "Take from balance"} />
        </Field>
        {addToBalance &&
          (platforms.length ? (
            <PlatformSelect
              key={currency}
              platforms={platforms}
              label={borrowed ? "Arrived on" : "Paid from"}
              defaultValue={[...platforms].sort((a, b) => b.balance - a.balance)[0]?.id}
            />
          ) : (
            <Text style={{ color: tokens.colorPaletteRedForeground1 }}>No {currency} platform. Untick &quot;{borrowed ? "Add to" : "Take from"} balance&quot; or add a {currency} platform.</Text>
          ))}
        {!addToBalance && borrowed && (
          <Checkbox
            name="paidExpense"
            checked={paidExpense}
            onChange={(_, d) => setPaidExpense(!!d.checked)}
            label="They paid something for me (count it as spending)"
          />
        )}
        {!addToBalance && borrowed && paidExpense && <CategorySelect categories={pocket.categories} />}

        <RepayPlanFields principal={principal} currency={currency} direction={direction} platforms={pocket.platforms} />
        <BudgetLinkSelect budgetItems={budgetItems.filter((b) => b.currency === currency)} />
        <Field label="Note">
          <Textarea name="note" />
        </Field>
      </div>
    </FormDialog>
  );
}

function EditDebtDialog({ pocket, debt, budgetItems, onClose }: { pocket: PocketContext; debt: DebtRow; budgetItems: BudgetItemOption[]; onClose: () => void }) {
  const { principal, onInput } = usePrincipalWatcher(debt.principal);
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit debt with ${debt.counterparty}`}
      submitLabel="Save changes"
      success="Debt saved"
      onSubmit={(fd) => updateDebt(pocket.id, debt.id, fd)}
    >
      <div onInput={onInput} style={{ display: "contents" }}>
        <Field label="With" required>
          <Input name="counterparty" defaultValue={debt.counterparty} />
        </Field>
        <AmountField name="principal" label="Total amount" currency={debt.currency} defaultValue={debt.principal} />
        <RepayPlanFields
          principal={principal}
          currency={debt.currency}
          direction={debt.direction}
          defaults={debt.plan}
          defaultDueOn={debt.dueOn}
          platforms={pocket.platforms}
          defaultPlatformId={debt.repayPlatformId}
        />
        <BudgetLinkSelect budgetItems={budgetItems} currentId={debt.budgetItemId} currentLabel={debt.budgetItemLabel} />
        <Field label="Note">
          <Textarea name="note" defaultValue={debt.note ?? ""} />
        </Field>
      </div>
    </FormDialog>
  );
}

function DebtPaymentDialog({ pocket, debt, onClose }: { pocket: PocketContext; debt: DebtRow; onClose: () => void }) {
  const today = todayISO();
  const borrowed = debt.direction === "borrowed";
  const left = Math.max(debt.remaining, 0);
  const schedule = scheduleFor(debt, today);
  // Suggest what's due now: late + this instalment, or the next one; never more than what's left.
  const suggested = Math.min(left, schedule ? (schedule.behind > 0 ? schedule.behind : schedule.next?.amount ?? left) : left);
  const active = pocket.platforms.filter((p) => !p.archived);
  const [addToBalance, setAddToBalance] = useState(true);
  // Default to the platform in the debt's currency that holds the most money.
  // Default to the debt's usual platform, else the one in its currency holding the most money.
  const [platformId, setPlatformId] = useState(
    (debt.repayPlatformId && active.some((p) => p.id === debt.repayPlatformId) ? debt.repayPlatformId : null) ??
      active.filter((p) => p.currency === debt.currency).sort((a, b) => b.balance - a.balance)[0]?.id ??
      active[0]?.id ??
      "",
  );
  const platform = pocket.platforms.find((p) => p.id === platformId);
  const sameCurrency = !addToBalance || platform?.currency === debt.currency;

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={borrowed ? `Pay ${debt.counterparty}` : `${debt.counterparty} pays you back`}
      submitLabel="Save payment"
      success="Payment saved"
      onSubmit={(fd) => recordDebtPayment(pocket.id, debt.id, fd)}
    >
      <Text>
        Left: <strong className="num">{formatAmount(left, debt.currency)}</strong>
        {schedule?.behind ? (
          <span style={{ color: tokens.colorPaletteRedForeground1 }}> · {formatAmount(schedule.behind, debt.currency)} late</span>
        ) : schedule?.next ? (
          <span style={{ color: tokens.colorNeutralForeground3 }}>
            {" "}
            · next {formatAmount(schedule.next.amount, debt.currency)} on {formatShortDate(schedule.next.date)}
          </span>
        ) : null}
      </Text>
      <Field
        hint={
          addToBalance
            ? borrowed
              ? "The money leaves a platform, so its balance goes down."
              : "The money arrives on a platform, so its balance goes up."
            : "Only the debt goes down. Use this when the money moved outside the app."
        }
      >
        <Checkbox name="addToBalance" checked={addToBalance} onChange={(_, d) => setAddToBalance(!!d.checked)} label={borrowed ? "Take from balance" : "Add to balance"} />
      </Field>
      {addToBalance && (
        <PlatformSelect platforms={active} label={borrowed ? "Paid from" : "Received on"} defaultValue={platformId} onChange={setPlatformId} />
      )}
      <FormGrid>
        <AmountField
          key={sameCurrency ? "same" : platform?.currency}
          currency={addToBalance ? platform?.currency : debt.currency}
          defaultValue={sameCurrency ? suggested : undefined}
          hint={suggested === left && left > 0 ? "This pays it off in full." : undefined}
        />
        <DateField />
      </FormGrid>
      {!sameCurrency && <AmountField name="debtAmount" label={`Settles (in ${debt.currency})`} currency={debt.currency} defaultValue={suggested} hint="How much of the debt this payment covers." />}
      <Field label="Note">
        <Input name="note" placeholder={borrowed ? `Repaid ${debt.counterparty}` : `${debt.counterparty} paid back`} />
      </Field>
    </FormDialog>
  );
}
