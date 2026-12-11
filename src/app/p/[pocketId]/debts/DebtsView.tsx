"use client";

import { ClientTabList } from "@/components/ClientTabList";
import {
  Badge,
  Button,
  Field,
  Input,
  makeStyles,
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
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  Payment20Regular,
} from "@fluentui/react-icons";
import { useState } from "react";
import { createDebt, deleteDebt, deleteTransaction, recordDebtPayment, setDebtClosed, updateDebt } from "@/app/actions/pocket";
import { Meter } from "@/components/Meter";
import { Amount, AmountField, CategorySelect, DateField, EmptyState, FormDialog, FormGrid, PageHeader, PlatformSelect, Surface, useRun } from "@/components/ui";
import type { BudgetItemOption } from "@/components/TransactionDialog";
import type { PocketContext } from "@/lib/data";
import { formatDate, formatShortDate, todayISO } from "@/lib/dates";
import { COMMON_CURRENCIES, formatAmount, toBase } from "@/lib/money";
import { TX_KIND_LABEL, type TxKind } from "@/lib/types";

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
  head: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" },
  title: { display: "flex", flexDirection: "column", gap: "4px" },
  line: { display: "flex", flexWrap: "wrap", gap: "4px 16px", color: tokens.colorNeutralForeground3 },
  meter: { margin: "12px 0 8px" },
  moves: { marginTop: "8px", borderTop: `1px solid ${tokens.colorNeutralStroke3}`, paddingTop: "8px", display: "grid", gap: "2px" },
  move: { display: "flex", alignItems: "center", gap: "12px", minHeight: "30px" },
  grow: { flex: 1, minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1 },
});

export function DebtsView({ pocket, debts, budgetItems }: { pocket: PocketContext; debts: DebtRow[]; budgetItems: BudgetItemOption[] }) {
  const s = useStyles();
  const { run } = useRun();
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<DebtRow | null>(null);
  const [paying, setPaying] = useState<DebtRow | null>(null);
  const today = todayISO();
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));

  const open = debts.filter((d) => !d.closed);
  const list = tab === "open" ? open : debts.filter((d) => d.closed);
  const sum = (dir: "borrowed" | "lent") =>
    open.filter((d) => d.direction === dir).reduce((a, d) => a + (toBase(Math.max(d.remaining, 0), d.currency, pocket.baseCurrency, pocket.rates) ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Debts"
        description="What you owe and what others owe you. Link a debt to the budget line it paid for."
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
          <EmptyState>{tab === "open" ? "No open debts." : "No settled debts yet."}</EmptyState>
        </Surface>
      ) : (
        <div className={s.list}>
          {list.map((d) => {
            const late = !d.closed && d.dueOn && d.dueOn < today && d.remaining > 0;
            return (
              <Surface key={d.id}>
                <div className={s.head}>
                  <div className={s.title}>
                    <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <Badge appearance="tint" color={d.direction === "borrowed" ? "warning" : "informative"}>
                        {d.direction === "borrowed" ? "You owe" : "Owes you"}
                      </Badge>
                      <Text weight="semibold" size={400}>
                        {d.counterparty}
                      </Text>
                    </span>
                    <span className={s.line}>
                      <Text size={200}>Since {formatDate(d.startedOn)}</Text>
                      {d.dueOn && (
                        <Text size={200} className={late ? s.late : undefined}>
                          {late ? "Overdue since" : "Due"} {formatDate(d.dueOn)}
                        </Text>
                      )}
                      {d.budgetItemLabel && <Text size={200}>Paid for: {d.budgetItemLabel}</Text>}
                    </span>
                    {d.note && <Text size={200}>{d.note}</Text>}
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
                    <div style={{ textAlign: "right" }}>
                      <Amount value={Math.max(d.remaining, 0)} currency={d.currency} size={500} weight="semibold" />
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
                            {!d.closed && (
                              <MenuItem icon={<Payment20Regular />} onClick={() => setPaying(d)}>
                                {d.direction === "borrowed" ? "Record repayment" : "Record money back"}
                              </MenuItem>
                            )}
                            <MenuItem icon={<Edit20Regular />} onClick={() => setEditing(d)}>
                              Edit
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
                                confirm(`Delete the debt with ${d.counterparty} and all its movements? Platform balances change back.`) &&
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
                  <Meter used={d.settled} limit={d.principal} label={`${d.counterparty}: settled vs total`} />
                </div>
                {d.movements.length > 0 && (
                  <div className={s.moves}>
                    {d.movements.map((m) => {
                      const p = m.platformId ? byId.get(m.platformId) : null;
                      return (
                        <div key={m.id} className={s.move}>
                          <Text size={200} className={`num ${s.muted}`} style={{ width: 64 }}>
                            {formatShortDate(m.occurredOn)}
                          </Text>
                          <Text size={200} className={s.grow}>
                            {TX_KIND_LABEL[m.kind]}
                            {p ? ` · ${p.name}` : " · paid directly"}
                          </Text>
                          <Amount value={m.amount} currency={p?.currency ?? d.currency} size={200} sign />
                          {pocket.canEdit && (
                            <Button
                              appearance="subtle"
                              size="small"
                              icon={<Delete20Regular />}
                              aria-label="Delete movement"
                              onClick={() => confirm("Delete this movement?") && run(() => deleteTransaction(pocket.id, m.id), "Deleted")}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      )}

      {creating && <NewDebtDialog pocket={pocket} budgetItems={budgetItems} onClose={() => setCreating(false)} />}

      {editing && (
        <FormDialog
          key={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={`Edit debt with ${editing.counterparty}`}
          submitLabel="Save changes"
          success="Debt saved"
          onSubmit={(fd) => updateDebt(pocket.id, editing.id, fd)}
        >
          <Field label="With" required>
            <Input name="counterparty" defaultValue={editing.counterparty} />
          </Field>
          <FormGrid>
            <AmountField name="principal" label="Total amount" currency={editing.currency} defaultValue={editing.principal} />
            <Field label="Due date">
              <Input type="date" name="dueOn" defaultValue={editing.dueOn ?? ""} />
            </Field>
          </FormGrid>
          <BudgetLinkSelect budgetItems={budgetItems} currentId={editing.budgetItemId} currentLabel={editing.budgetItemLabel} />
          <Field label="Note">
            <Textarea name="note" defaultValue={editing.note ?? ""} />
          </Field>
        </FormDialog>
      )}

      {paying && <DebtPaymentDialog pocket={pocket} debt={paying} onClose={() => setPaying(null)} />}
    </>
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

function NewDebtDialog({ pocket, budgetItems, onClose }: { pocket: PocketContext; budgetItems: BudgetItemOption[]; onClose: () => void }) {
  const [direction, setDirection] = useState<"borrowed" | "lent">("borrowed");
  const [currency, setCurrency] = useState(pocket.baseCurrency);
  const [movement, setMovement] = useState<"platform" | "paid_expense" | "none">("platform");
  const platforms = pocket.platforms.filter((p) => p.currency === currency);
  const effectiveMovement = movement === "paid_expense" && direction === "lent" ? "platform" : movement;

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Add debt" submitLabel="Add debt" success="Debt added" onSubmit={(fd) => createDebt(pocket.id, fd)}>
      <input type="hidden" name="direction" value={direction} />
      <input type="hidden" name="movement" value={effectiveMovement} />
      <RadioGroup layout="horizontal" value={direction} onChange={(_, d) => setDirection(d.value as "borrowed" | "lent")} aria-label="Direction">
        <Radio value="borrowed" label="I borrowed" />
        <Radio value="lent" label="I lent" />
      </RadioGroup>
      <Field label={direction === "borrowed" ? "Borrowed from" : "Lent to"} required>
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
      <FormGrid>
        <DateField name="startedOn" label="Date" />
        <Field label="Due date">
          <Input type="date" name="dueOn" />
        </Field>
      </FormGrid>
      <Field label="How did the money move?">
        <RadioGroup value={effectiveMovement} onChange={(_, d) => setMovement(d.value as typeof movement)}>
          <Radio value="platform" label={direction === "borrowed" ? "It arrived on one of my platforms" : "It left one of my platforms"} />
          {direction === "borrowed" && <Radio value="paid_expense" label="They paid an expense for me directly" />}
          <Radio value="none" label="Just record the debt, no money moves here" />
        </RadioGroup>
      </Field>
      {effectiveMovement === "platform" &&
        (platforms.length ? (
          <PlatformSelect platforms={platforms} label={direction === "borrowed" ? "Arrived on" : "Paid from"} />
        ) : (
          <Text style={{ color: tokens.colorPaletteRedForeground1 }}>No {currency} platform. Pick another option or add a {currency} platform.</Text>
        ))}
      {effectiveMovement === "paid_expense" && <CategorySelect categories={pocket.categories} />}
      <BudgetLinkSelect budgetItems={budgetItems.filter((b) => b.currency === currency)} />
      <Field label="Note">
        <Textarea name="note" />
      </Field>
    </FormDialog>
  );
}

function DebtPaymentDialog({ pocket, debt, onClose }: { pocket: PocketContext; debt: DebtRow; onClose: () => void }) {
  const [platformId, setPlatformId] = useState(pocket.platforms.find((p) => !p.archived && p.currency === debt.currency)?.id ?? pocket.platforms[0]?.id ?? "");
  const platform = pocket.platforms.find((p) => p.id === platformId);
  const sameCurrency = platform?.currency === debt.currency;
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={debt.direction === "borrowed" ? `Repay ${debt.counterparty}` : `${debt.counterparty} pays you back`}
      submitLabel="Save"
      success="Saved"
      onSubmit={(fd) => recordDebtPayment(pocket.id, debt.id, fd)}
    >
      <Text>
        Left: <strong className="num">{formatAmount(Math.max(debt.remaining, 0), debt.currency)}</strong>
      </Text>
      <PlatformSelect platforms={pocket.platforms} label={debt.direction === "borrowed" ? "Paid from" : "Received on"} defaultValue={platformId} onChange={setPlatformId} />
      <FormGrid>
        <AmountField currency={platform?.currency} defaultValue={sameCurrency ? Math.max(debt.remaining, 0) : undefined} />
        <DateField />
      </FormGrid>
      {!sameCurrency && <AmountField name="debtAmount" label={`Settles (in ${debt.currency})`} currency={debt.currency} hint="How much of the debt this payment covers." />}
    </FormDialog>
  );
}
