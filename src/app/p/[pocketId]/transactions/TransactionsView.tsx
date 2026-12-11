"use client";

import {
  Badge,
  Button,
  makeStyles,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Text,
  tokens,
} from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { Add20Regular, Delete20Regular, Edit20Regular, MoreHorizontal20Regular } from "@fluentui/react-icons";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { deleteTransaction } from "@/app/actions/pocket";
import { MonthPicker } from "@/components/MonthPicker";
import { TransactionDialog, type BudgetItemOption } from "@/components/TransactionDialog";
import { Amount, categoryLabel, EmptyState, PageHeader, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatDay } from "@/lib/dates";
import { toBase } from "@/lib/money";
import { isIncome, isSpending, TX_KIND_LABEL, type Tx } from "@/lib/types";

const useStyles = makeStyles({
  toolbar: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "16px" },
  sums: { display: "flex", flexWrap: "wrap", gap: "24px" },
  sum: { display: "flex", flexDirection: "column" },
  muted: { color: tokens.colorNeutralForeground3 },
  day: {
    padding: "10px 20px 6px",
    backgroundColor: tokens.colorNeutralBackground2,
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    display: "flex",
    justifyContent: "space-between",
  },
  main: { display: "flex", flexDirection: "column", gap: "2px", padding: "8px 0" },
  meta: { display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center", color: tokens.colorNeutralForeground3 },
  amount: { textAlign: "right", width: "160px" },
  actions: { width: "48px" },
  dot: { width: "8px", height: "8px", borderRadius: "50%", display: "inline-block" },
});

export function TransactionsView({
  pocket,
  month,
  platformId,
  txs,
  budgetItems,
}: {
  pocket: PocketContext;
  month: string;
  platformId: string;
  txs: Tx[];
  budgetItems: BudgetItemOption[];
}) {
  const s = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { run } = useRun();
  const [editing, setEditing] = useState<Tx | null>(null);
  const platformById = useMemo(() => new Map(pocket.platforms.map((p) => [p.id, p])), [pocket.platforms]);

  const days = useMemo(() => {
    const m = new Map<string, Tx[]>();
    for (const t of txs) m.set(t.occurredOn, [...(m.get(t.occurredOn) ?? []), t]);
    return [...m.entries()];
  }, [txs]);

  const totals = useMemo(() => {
    let inc = 0;
    let out = 0;
    for (const t of txs) {
      const cur = t.platformId ? platformById.get(t.platformId)?.currency : undefined;
      const v = cur ? toBase(t.amount, cur, pocket.baseCurrency, pocket.rates) ?? 0 : 0;
      if (isIncome(t)) inc += v;
      if (isSpending(t)) out += -v;
    }
    return { inc, out };
  }, [txs, platformById, pocket]);

  const setPlatform = (id: string) => {
    const next = new URLSearchParams(sp.toString());
    if (id) next.set("platform", id);
    else next.delete("platform");
    router.push(`${pathname}?${next.toString()}`);
  };

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Income and spending on every platform. Transfers and debt movements show here too."
        actions={
          pocket.canEdit && (
            <TransactionDialog
              pocketId={pocket.id}
              platforms={pocket.platforms}
              categories={pocket.categories}
              budgetItems={budgetItems}
              defaultPlatformId={platformId || undefined}
              trigger={
                <Button appearance="primary" icon={<Add20Regular />}>
                  Add transaction
                </Button>
              }
            />
          )
        }
      />
      <div className={s.toolbar}>
        <MonthPicker month={month} />
        <Select value={platformId} onChange={(_, d) => setPlatform(d.value)} aria-label="Platform filter" style={{ width: 220 }}>
          <option value="">All platforms</option>
          {pocket.platforms.map((p) => (
            <option key={p.id} value={p.id} data-swatch={p.color ?? undefined}>
              {p.name}
            </option>
          ))}
        </Select>
        <div className={s.sums}>
          <div className={s.sum}>
            <Text size={200} className={s.muted}>
              Income
            </Text>
            <Amount value={totals.inc} currency={pocket.baseCurrency} weight="semibold" />
          </div>
          <div className={s.sum}>
            <Text size={200} className={s.muted}>
              Spending
            </Text>
            <Amount value={totals.out} currency={pocket.baseCurrency} weight="semibold" />
          </div>
        </div>
      </div>

      <Surface flush>
        {days.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState>Nothing recorded this month{platformId ? " on this platform" : ""}.</EmptyState>
          </div>
        ) : (
          days.map(([day, list]) => (
            <div key={day}>
              <div className={s.day}>
                <Text size={200} weight="semibold">
                  {formatDay(day)}
                </Text>
              </div>
              <Table aria-label={`Transactions on ${formatDay(day)}`} size="medium">
                <TableBody>
                  {list.map((t) => {
                    const p = t.platformId ? platformById.get(t.platformId) : undefined;
                    const cat = categoryLabel(pocket.categories, t.categoryId);
                    const editable = t.kind === "income" || t.kind === "expense";
                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <div className={s.main}>
                            <Text weight="semibold">{t.description || TX_KIND_LABEL[t.kind]}</Text>
                            <span className={s.meta}>
                              {p ? (
                                <>
                                  <span className={s.dot} style={{ backgroundColor: p.color }} aria-hidden />
                                  <Text size={200}>{p.name}</Text>
                                </>
                              ) : (
                                <Text size={200}>Paid by lender</Text>
                              )}
                              {t.kind !== "income" && t.kind !== "expense" && (
                                <Badge appearance="outline" size="small" color="informative">
                                  {TX_KIND_LABEL[t.kind]}
                                </Badge>
                              )}
                              {cat && <Text size={200}>· {cat}</Text>}
                              {t.budgetItemId && (
                                <Badge appearance="tint" size="small" color="brand">
                                  budget
                                </Badge>
                              )}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className={s.amount} style={{ justifyContent: "flex-end" }}>
                          <Amount value={t.amount} currency={p?.currency ?? pocket.baseCurrency} sign weight="semibold" />
                        </TableCell>
                        <TableCell className={s.actions}>
                          {pocket.canEdit && (
                            <Menu positioning="below-end">
                              <MenuTrigger disableButtonEnhancement>
                                <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label="Transaction actions" />
                              </MenuTrigger>
                              <MenuPopover>
                                <MenuList>
                                  {editable && (
                                    <MenuItem icon={<Edit20Regular />} onClick={() => setEditing(t)}>
                                      Edit
                                    </MenuItem>
                                  )}
                                  <MenuItem
                                    icon={<Delete20Regular />}
                                    onClick={() => {
                                      const msg = t.transferId
                                        ? "Delete this transfer? Both sides of it are removed."
                                        : "Delete this transaction? Balances update right away.";
                                      if (confirm(msg)) run(() => deleteTransaction(pocket.id, t.id), "Deleted");
                                    }}
                                  >
                                    {t.transferId ? "Delete transfer" : "Delete"}
                                  </MenuItem>
                                </MenuList>
                              </MenuPopover>
                            </Menu>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ))
        )}
      </Surface>

      {editing && (
        <TransactionDialog
          key={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          pocketId={pocket.id}
          platforms={pocket.platforms}
          categories={pocket.categories}
          budgetItems={budgetItems}
          tx={editing}
        />
      )}
    </>
  );
}
