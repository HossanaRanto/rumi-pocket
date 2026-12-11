"use client";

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
  mergeClasses,
  Text,
  tokens,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowLeft20Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  Payment20Regular,
  ReceiptAdd20Regular,
  SubtractSquareMultiple20Regular,
} from "@fluentui/react-icons";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { deleteBudget, deleteBudgetItem, deleteTransaction, saveBudgetItem } from "@/app/actions/pocket";
import { Meter, meterStatus } from "@/components/Meter";
import { TransactionDialog } from "@/components/TransactionDialog";
import { Amount, AmountField, categoryLabel, CategorySelect, EmptyState, FormDialog, FormGrid, PageHeader, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatMonth, formatShortDate, monthEnd, todayISO } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import { stillToPayOnLines } from "@/lib/budgetMath";
import type { DebtDue } from "@/lib/debtDues";

type Item = {
  id: string;
  parentId: string | null;
  name: string;
  categoryId: string | null;
  planned: number;
  plannedOn: string | null;
  actual: number;
};
type Payment = { id: string; itemId: string; platformId: string | null; amount: number; occurredOn: string; description: string | null; debtId: string | null };
type DebtLink = { id: string; counterparty: string; direction: "borrowed" | "lent"; itemId: string };

const useStyles = makeStyles({
  back: { marginTop: "12px", marginLeft: "-8px" },
  summary: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    overflow: "hidden",
    marginBottom: "16px",
  },
  figure: { display: "flex", flexDirection: "column", gap: "2px", padding: "18px 24px", borderRight: `1px solid ${tokens.colorNeutralStroke3}` },
  muted: { color: tokens.colorNeutralForeground3 },
  over: { color: tokens.colorPaletteRedForeground1 },
  head: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 130px 130px 130px 44px",
    gap: "12px",
    padding: "10px 12px 10px 20px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    color: tokens.colorNeutralForeground3,
    "@media (max-width: 760px)": { display: "none" },
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 130px 130px 130px 44px",
    alignItems: "center",
    gap: "4px 12px",
    padding: "10px 12px 10px 20px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    "@media (max-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr) auto 44px", gridTemplateAreas: '"name name act" "plan real act" "bar bar bar"' },
  },
  sub: { paddingLeft: "48px", backgroundColor: tokens.colorNeutralBackground1 },
  name: { display: "flex", flexDirection: "column", gap: "4px", minWidth: 0, "@media (max-width: 760px)": { gridArea: "name" } },
  nameLine: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
  num: { textAlign: "right", "@media (max-width: 760px)": { textAlign: "left" } },
  mobileLabel: { display: "none", "@media (max-width: 760px)": { display: "inline", color: tokens.colorNeutralForeground3, marginRight: "4px" } },
  hideSm: { "@media (max-width: 760px)": { display: "none" } },
  meter: { maxWidth: "320px" },
  payments: { padding: "4px 12px 12px 48px", display: "flex", flexDirection: "column", gap: "2px", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
  payment: { display: "flex", alignItems: "center", gap: "12px", minHeight: "32px" },
  grow: { flex: 1, minWidth: 0 },
  toggle: { minWidth: 0, padding: "0 4px", height: "24px" },
  duesCard: { marginTop: "16px" },
  duesHead: { display: "flex", flexDirection: "column", gap: "2px", padding: "16px 20px 10px" },
  dueRow: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px 12px",
    padding: "10px 16px 10px 20px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
  },
});

function DueBadge({ status }: { status: DebtDue["status"] }) {
  const m = {
    paid: { color: "success", text: "Paid" },
    partial: { color: "warning", text: "Part paid" },
    late: { color: "danger", text: "Late" },
    due: { color: "warning", text: "Due today" },
    upcoming: { color: "informative", text: "Upcoming" },
  } as const;
  return (
    <Badge appearance="tint" size="small" color={m[status].color}>
      {m[status].text}
    </Badge>
  );
}

export function BudgetDetailView({
  pocket,
  budget,
  items,
  payments,
  debts,
  dues,
  isCurrentMonth,
}: {
  pocket: PocketContext;
  budget: { id: string; platformId: string; month: string; note: string | null };
  items: Item[];
  payments: Payment[];
  debts: DebtLink[];
  dues: DebtDue[];
  isCurrentMonth: boolean;
}) {
  const s = useStyles();
  const router = useRouter();
  const { run } = useRun();
  const platform = pocket.platforms.find((p) => p.id === budget.platformId);
  const cur = platform?.currency ?? pocket.baseCurrency;
  const [editing, setEditing] = useState<{ item?: Item; parentId?: string | null } | null>(null);
  const [paying, setPaying] = useState<Item | null>(null);
  const [unplanned, setUnplanned] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const tree = useMemo(() => {
    const parents = items.filter((i) => !i.parentId);
    return parents.map((p) => {
      const children = items.filter((c) => c.parentId === p.id);
      const planned = children.length ? children.reduce((a, c) => a + c.planned, 0) : p.planned;
      const actual = p.actual + children.reduce((a, c) => a + c.actual, 0);
      return { ...p, planned, actual, children };
    });
  }, [items]);

  // Debt payments due this month count as part of the plan until they're paid.
  const duePlanned = dues.reduce((a, d) => a + d.amount, 0);
  const duePaid = dues.reduce((a, d) => a + d.paid, 0);
  const dueLeft = dues.reduce((a, d) => a + Math.max(d.amount - d.paid, 0), 0);
  const planned = tree.reduce((a, i) => a + i.planned, 0) + duePlanned;
  const actual = tree.reduce((a, i) => a + i.actual, 0) + duePaid;
  const left = stillToPayOnLines(items) + dueLeft;
  const afterPlan = (platform?.balance ?? 0) - left;

  const itemOptions = items.map((i) => {
    const parent = i.parentId ? items.find((p) => p.id === i.parentId) : null;
    return { id: i.id, label: parent ? `${parent.name} › ${i.name}` : i.name, currency: cur, platformId: budget.platformId };
  });

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const renderRow = (i: Item & { children?: Item[] }, isSub: boolean) => {
    const own = payments.filter((p) => p.itemId === i.id);
    const linkedDebts = debts.filter((d) => d.itemId === i.id);
    const status = meterStatus(i.actual, i.planned);
    const remaining = i.planned - i.actual;
    const cat = categoryLabel(pocket.categories, i.categoryId);
    const hasChildren = !!i.children?.length;
    return (
      <div key={i.id}>
        <div className={mergeClasses(s.row, isSub && s.sub)}>
          <div className={s.name}>
            <span className={s.nameLine}>
              <Text weight={isSub ? "regular" : "semibold"}>{i.name}</Text>
              {i.planned === 0 && !hasChildren && i.actual > 0 && (
                <Badge appearance="tint" color="informative" size="small">
                  Unplanned
                </Badge>
              )}
              {own.length > 0 && (
                <Button
                  appearance="transparent"
                  size="small"
                  className={s.toggle}
                  icon={expanded.has(i.id) ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
                  onClick={() => toggle(i.id)}
                  aria-expanded={expanded.has(i.id)}
                >
                  {own.length} payment{own.length === 1 ? "" : "s"}
                </Button>
              )}
              {linkedDebts.map((d) => (
                <Badge key={d.id} appearance="tint" color="warning" size="small">
                  {d.direction === "borrowed" ? `debt to ${d.counterparty}` : `lent to ${d.counterparty}`}
                </Badge>
              ))}
            </span>
            {(cat || i.plannedOn) && (
              <Text size={200} className={s.muted}>
                {[cat, i.plannedOn ? `due ${formatShortDate(i.plannedOn)}` : null].filter(Boolean).join(" · ")}
              </Text>
            )}
            <div className={s.meter}>
              <Meter used={i.actual} limit={i.planned} thin label={`${i.name}: spent vs planned`} />
            </div>
          </div>
          <div className={s.num}>
            <span className={s.mobileLabel}>Planned</span>
            <Amount value={i.planned} currency={cur} />
            {hasChildren && (
              <Text size={100} className={s.muted} block>
                sum of sub-expenses
              </Text>
            )}
          </div>
          <div className={s.num}>
            <span className={s.mobileLabel}>Real</span>
            <Amount value={i.actual} currency={cur} weight="semibold" />
          </div>
          <div className={mergeClasses(s.num, s.hideSm)}>
            <Text className={mergeClasses("num", status === "over" ? s.over : s.muted)}>
              {remaining >= 0 ? formatAmount(remaining, cur) : `${formatAmount(-remaining, cur)} over`}
            </Text>
          </div>
          <div>
            {pocket.canEdit && (
              <Menu positioning="below-end">
                <MenuTrigger disableButtonEnhancement>
                  <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${i.name}`} />
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    <MenuItem icon={<Payment20Regular />} onClick={() => setPaying(i)}>
                      Record payment
                    </MenuItem>
                    {!isSub && (
                      <MenuItem icon={<SubtractSquareMultiple20Regular />} onClick={() => setEditing({ parentId: i.id })}>
                        Add sub-expense
                      </MenuItem>
                    )}
                    <MenuItem icon={<Edit20Regular />} onClick={() => setEditing({ item: items.find((x) => x.id === i.id) })}>
                      Edit
                    </MenuItem>
                    <MenuDivider />
                    <MenuItem
                      icon={<Delete20Regular />}
                      onClick={() =>
                        confirm(`Remove ${i.name} from the budget? Payments already recorded stay in Transactions.`) &&
                        run(() => deleteBudgetItem(pocket.id, i.id), "Line removed")
                      }
                    >
                      Remove line
                    </MenuItem>
                  </MenuList>
                </MenuPopover>
              </Menu>
            )}
          </div>
        </div>
        {expanded.has(i.id) && own.length > 0 && (
          <div className={s.payments}>
            {own.map((p) => {
              const pl = p.platformId ? pocket.platforms.find((x) => x.id === p.platformId) : null;
              return (
                <div key={p.id} className={s.payment}>
                  <Text size={200} className={mergeClasses("num", s.muted)} style={{ width: 64 }}>
                    {formatShortDate(p.occurredOn)}
                  </Text>
                  <Text size={200} className={s.grow}>
                    {p.description || "Payment"}
                    {pl && pl.id !== budget.platformId ? ` · from ${pl.name}` : !pl ? " · paid by lender" : ""}
                  </Text>
                  <Amount value={p.amount} currency={cur} size={200} />
                  {pocket.canEdit && (
                    <Button
                      appearance="subtle"
                      size="small"
                      icon={<Delete20Regular />}
                      aria-label="Delete payment"
                      onClick={() => confirm("Delete this payment?") && run(() => deleteTransaction(pocket.id, p.id), "Payment deleted")}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const editItem = editing?.item;
  const parentId = editItem ? editItem.parentId : editing?.parentId ?? null;
  const parentName = parentId ? items.find((x) => x.id === parentId)?.name : null;

  return (
    <>
      <Button appearance="subtle" icon={<ArrowLeft20Regular />} className={s.back} onClick={() => router.push(`/p/${pocket.id}/budgets?month=${budget.month.slice(0, 7)}`)}>
        All budgets
      </Button>
      <PageHeader
        title={`${platform?.name ?? "Budget"} · ${formatMonth(budget.month)}`}
        description={budget.note ?? undefined}
        actions={
          pocket.canEdit && (
            <>
              <Button appearance="primary" icon={<Add20Regular />} onClick={() => setEditing({})}>
                Add expense line
              </Button>
              <Button icon={<ReceiptAdd20Regular />} onClick={() => setUnplanned(true)}>
                Unplanned expense
              </Button>
              <Menu positioning="below-end">
                <MenuTrigger disableButtonEnhancement>
                  <Button icon={<MoreHorizontal20Regular />} aria-label="More budget actions" />
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    <MenuItem
                      icon={<Delete20Regular />}
                      onClick={async () => {
                        if (confirm("Delete this budget and its lines? Payments stay in Transactions.")) {
                          const ok = await run(() => deleteBudget(pocket.id, budget.id), "Budget deleted");
                          if (ok) router.push(`/p/${pocket.id}/budgets?month=${budget.month.slice(0, 7)}`);
                        }
                      }}
                    >
                      Delete budget
                    </MenuItem>
                  </MenuList>
                </MenuPopover>
              </Menu>
            </>
          )
        }
      />

      <div className={mergeClasses("rp-glass rp-rise", s.summary)}>
        <div className={s.figure}>
          <Text size={200} className={s.muted}>
            Planned
          </Text>
          <Amount value={planned} currency={cur} size={500} weight="semibold" />
        </div>
        <div className={s.figure}>
          <Text size={200} className={s.muted}>
            Spent so far
          </Text>
          <Amount value={actual} currency={cur} size={500} weight="semibold" />
        </div>
        <div className={s.figure}>
          <Text size={200} className={s.muted}>
            Still to pay
          </Text>
          <Amount value={left} currency={cur} size={500} weight="semibold" />
        </div>
        {isCurrentMonth && (
          <div className={s.figure}>
            <Text size={200} className={s.muted}>
              {platform?.name} after planned payments
            </Text>
            <Text size={500} weight="semibold" className="num" style={{ color: afterPlan < 0 ? tokens.colorPaletteRedForeground1 : undefined }}>
              {formatAmount(afterPlan, cur)}
            </Text>
            <Text size={100} className={s.muted}>
              Now {formatAmount(platform?.balance ?? 0, cur)}, until the rest is paid
            </Text>
          </div>
        )}
      </div>

      <Surface flush>
        {tree.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState
              action={
                pocket.canEdit ? (
                  <Button icon={<Add20Regular />} onClick={() => setEditing({})}>
                    Add expense line
                  </Button>
                ) : undefined
              }
            >
              List what you plan to pay this month: rent, groceries, transport…
            </EmptyState>
          </div>
        ) : (
          <>
            <div className={s.head}>
              <Text size={200}>Expense</Text>
              <Text size={200} style={{ textAlign: "right" }}>
                Planned
              </Text>
              <Text size={200} style={{ textAlign: "right" }}>
                Real
              </Text>
              <Text size={200} style={{ textAlign: "right" }}>
                Remaining
              </Text>
              <span />
            </div>
            {tree.map((i) => (
              <div key={i.id}>
                {renderRow(i, false)}
                {i.children.map((c) => renderRow(c, true))}
              </div>
            ))}
          </>
        )}
      </Surface>

      {dues.length > 0 && (
        <Surface flush className={s.duesCard}>
          <div className={s.duesHead}>
            <Text weight="semibold" size={400}>
              Debt payments this month
            </Text>
            <Text size={200} className={s.muted}>
              Counted in the totals above until they&apos;re paid.
            </Text>
          </div>
          {dues.map((d) => (
            <div key={`${d.debtId}-${d.date}`} className={s.dueRow}>
              <Text size={200} className={mergeClasses("num", s.muted)} style={{ width: 64 }}>
                {formatShortDate(d.date)}
              </Text>
              <span className={s.grow}>
                <Text block>Repay {d.counterparty}</Text>
                <Text size={200} className={s.muted} block>
                  {d.label}
                  {d.status === "partial" ? ` · ${formatAmount(d.paid, cur)} paid` : ""}
                </Text>
              </span>
              <Amount value={d.amount} currency={cur} weight="semibold" />
              <DueBadge status={d.status} />
              {pocket.canEdit && d.status !== "paid" && (
                <Button size="small" icon={<Payment20Regular />} onClick={() => router.push(`/p/${pocket.id}/debts?pay=${d.debtId}`)}>
                  Pay
                </Button>
              )}
            </div>
          ))}
        </Surface>
      )}

      {editing && (
        <FormDialog
          key={editItem?.id ?? `new-${parentId}`}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editItem ? `Edit ${editItem.name}` : parentName ? `Sub-expense of ${parentName}` : "Add expense line"}
          submitLabel={editItem ? "Save changes" : "Add line"}
          success={editItem ? "Line saved" : "Line added"}
          onSubmit={(fd) => saveBudgetItem(pocket.id, budget.id, editItem?.id ?? null, fd)}
        >
          <input type="hidden" name="parentId" value={parentId ?? ""} />
          <Field label="Expense" required>
            <Input name="name" defaultValue={editItem?.name} autoFocus placeholder="e.g. Rent, Groceries, Internet" />
          </Field>
          <FormGrid>
            <AmountField
              name="planned"
              label="Planned amount"
              currency={cur}
              defaultValue={editItem?.planned}
              required={false}
              hint={items.some((x) => x.parentId === editItem?.id) ? "Ignored: the sum of sub-expenses is used." : undefined}
            />
            <Field label="Due date">
              <Input type="date" name="plannedOn" defaultValue={editItem?.plannedOn ?? ""} />
            </Field>
          </FormGrid>
          <CategorySelect
            categories={pocket.categories}
            defaultValue={editItem?.categoryId ?? (parentId ? items.find((x) => x.id === parentId)?.categoryId : undefined)}
          />
        </FormDialog>
      )}

      {unplanned && platform && (
        <TransactionDialog
          open
          onOpenChange={(o) => !o && setUnplanned(false)}
          pocketId={pocket.id}
          platforms={pocket.platforms.filter((p) => p.currency === cur)}
          categories={pocket.categories}
          budgetItems={itemOptions}
          defaultKind="expense"
          lockKind
          defaultPlatformId={budget.platformId}
          defaultBudgetItemId="unplanned"
          // Keep the date inside this budget's month.
          defaultDate={isCurrentMonth ? todayISO() : monthEnd(budget.month)}
        />
      )}

      {paying && platform && (
        <TransactionDialog
          key={paying.id}
          open
          onOpenChange={(o) => !o && setPaying(null)}
          pocketId={pocket.id}
          platforms={pocket.platforms.filter((p) => p.currency === cur)}
          categories={pocket.categories}
          budgetItems={itemOptions}
          defaultKind="expense"
          lockKind
          defaultPlatformId={budget.platformId}
          defaultBudgetItemId={paying.id}
          defaultDescription={paying.name}
          defaultCategoryId={paying.categoryId}
        />
      )}
    </>
  );
}
