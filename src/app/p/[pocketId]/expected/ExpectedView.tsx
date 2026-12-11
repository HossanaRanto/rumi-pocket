"use client";

import { ClientTabList } from "@/components/ClientTabList";
import {
  Badge,
  Button,
  Field,
  Input,
  makeStyles,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  tokens,
} from "@fluentui/react-components";
import { Add20Regular, Checkmark20Regular, Delete20Regular, Dismiss20Regular, Edit20Regular, MoreHorizontal20Regular, ArrowUndo20Regular } from "@fluentui/react-icons";
import { useState } from "react";
import { deleteExpectedPayment, receiveExpectedPayment, saveExpectedPayment, setExpectedStatus } from "@/app/actions/pocket";
import { Amount, AmountField, CategorySelect, DateField, EmptyState, FormDialog, FormGrid, PageHeader, PlatformSelect, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatDate, todayISO } from "@/lib/dates";
import { formatAmount, toBase } from "@/lib/money";

export type ExpectedRow = {
  id: string;
  platformId: string;
  title: string;
  payer: string | null;
  amount: number;
  expectedOn: string;
  categoryId: string | null;
  status: "pending" | "received" | "cancelled";
  note: string | null;
  received: { amount: number; on: string } | null;
};

const useStyles = makeStyles({
  tabs: { marginBottom: "12px" },
  muted: { color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1 },
  total: { display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "16px" },
  hideSm: { "@media (max-width: 640px)": { display: "none" } },
});

export function ExpectedView({ pocket, rows }: { pocket: PocketContext; rows: ExpectedRow[] }) {
  const s = useStyles();
  const { run } = useRun();
  const [tab, setTab] = useState<"pending" | "received" | "cancelled">("pending");
  const [editing, setEditing] = useState<ExpectedRow | "new" | null>(null);
  const [receiving, setReceiving] = useState<ExpectedRow | null>(null);
  const today = todayISO();
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const list = rows.filter((r) => r.status === tab);
  if (tab !== "pending") list.reverse();
  const pendingTotal = rows
    .filter((r) => r.status === "pending")
    .reduce((a, r) => a + (toBase(r.amount, byId.get(r.platformId)?.currency ?? "", pocket.baseCurrency, pocket.rates) ?? 0), 0);

  const edit = editing === "new" ? null : editing;

  return (
    <>
      <PageHeader
        title="Expected payments"
        description="Money you are waiting for: salary, client invoices, someone paying you back. Mark it received when it lands."
        actions={
          pocket.canEdit && (
            <Button appearance="primary" icon={<Add20Regular />} onClick={() => setEditing("new")}>
              Add expected payment
            </Button>
          )
        }
      />
      <div className={s.total}>
        <Text className={s.muted}>Waiting for</Text>
        <Amount value={pendingTotal} currency={pocket.baseCurrency} size={600} weight="semibold" />
      </div>
      <ClientTabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as typeof tab)} className={s.tabs}>
        <Tab value="pending">Pending ({rows.filter((r) => r.status === "pending").length})</Tab>
        <Tab value="received">Received</Tab>
        <Tab value="cancelled">Cancelled</Tab>
      </ClientTabList>
      <Surface flush>
        {list.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState>{tab === "pending" ? "Nothing pending. Add a payment you expect to receive." : `No ${tab} payments.`}</EmptyState>
          </div>
        ) : (
          <Table aria-label="Expected payments">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Payment</TableHeaderCell>
                <TableHeaderCell>{tab === "received" ? "Received" : "Expected"}</TableHeaderCell>
                <TableHeaderCell className={s.hideSm}>Platform</TableHeaderCell>
                <TableHeaderCell style={{ textAlign: "right" }}>Amount</TableHeaderCell>
                <TableHeaderCell style={{ width: 48 }} aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((r) => {
                const p = byId.get(r.platformId);
                const late = r.status === "pending" && r.expectedOn < today;
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div style={{ padding: "6px 0" }}>
                        <Text weight="semibold" block>
                          {r.title}
                        </Text>
                        {r.payer && (
                          <Text size={200} className={s.muted}>
                            from {r.payer}
                          </Text>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {r.status === "received" && r.received ? (
                        <Text className="num">{formatDate(r.received.on)}</Text>
                      ) : (
                        <span>
                          <Text className={`num ${late ? s.late : ""}`}>{formatDate(r.expectedOn)}</Text>
                          {late && (
                            <Badge appearance="tint" color="danger" size="small" style={{ marginLeft: 6 }}>
                              late
                            </Badge>
                          )}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={s.hideSm}>{p?.name}</TableCell>
                    <TableCell style={{ justifyContent: "flex-end" }}>
                      <span style={{ textAlign: "right" }}>
                        <Amount value={r.received?.amount ?? r.amount} currency={p?.currency ?? ""} weight="semibold" />
                        {r.received && r.received.amount !== r.amount && (
                          <Text size={200} className={s.muted} block>
                            expected {formatAmount(r.amount, p?.currency ?? "")}
                          </Text>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>
                      {pocket.canEdit && (
                        <Menu positioning="below-end">
                          <MenuTrigger disableButtonEnhancement>
                            <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${r.title}`} />
                          </MenuTrigger>
                          <MenuPopover>
                            <MenuList>
                              {r.status === "pending" && (
                                <>
                                  <MenuItem icon={<Checkmark20Regular />} onClick={() => setReceiving(r)}>
                                    Mark received
                                  </MenuItem>
                                  <MenuItem icon={<Edit20Regular />} onClick={() => setEditing(r)}>
                                    Edit
                                  </MenuItem>
                                  <MenuItem icon={<Dismiss20Regular />} onClick={() => run(() => setExpectedStatus(pocket.id, r.id, "cancelled"), "Marked as cancelled")}>
                                    Won&apos;t come
                                  </MenuItem>
                                </>
                              )}
                              {r.status === "cancelled" && (
                                <MenuItem icon={<ArrowUndo20Regular />} onClick={() => run(() => setExpectedStatus(pocket.id, r.id, "pending"), "Back to pending")}>
                                  Expect it again
                                </MenuItem>
                              )}
                              <MenuItem
                                icon={<Delete20Regular />}
                                onClick={() =>
                                  confirm(r.status === "received" ? "Delete this record? The income transaction stays." : `Delete ${r.title}?`) &&
                                  run(() => deleteExpectedPayment(pocket.id, r.id), "Deleted")
                                }
                              >
                                Delete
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
        )}
      </Surface>

      {editing && (
        <FormDialog
          key={edit?.id ?? "new"}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={edit ? `Edit ${edit.title}` : "Add expected payment"}
          submitLabel={edit ? "Save changes" : "Add"}
          success={edit ? "Saved" : "Expected payment added"}
          onSubmit={(fd) => saveExpectedPayment(pocket.id, edit?.id ?? null, fd)}
        >
          <Field label="What is it" required>
            <Input name="title" defaultValue={edit?.title} autoFocus placeholder="e.g. December salary, Invoice #12" />
          </Field>
          <Field label="From">
            <Input name="payer" defaultValue={edit?.payer ?? ""} placeholder="Optional: employer, client, person" />
          </Field>
          <PlatformSelect platforms={pocket.platforms} label="Arrives on" defaultValue={edit?.platformId} />
          <FormGrid>
            <AmountField defaultValue={edit?.amount} />
            <DateField label="Expected on" defaultValue={edit?.expectedOn} />
          </FormGrid>
          <CategorySelect categories={pocket.categories} kind="income" defaultValue={edit?.categoryId} />
        </FormDialog>
      )}

      {receiving && (
        <FormDialog
          key={receiving.id}
          open
          onOpenChange={(o) => !o && setReceiving(null)}
          title={`Received: ${receiving.title}`}
          submitLabel="Mark received"
          success="Income recorded"
          onSubmit={(fd) => receiveExpectedPayment(pocket.id, receiving.id, fd)}
        >
          <Text>The amount is added to {byId.get(receiving.platformId)?.name} as income. Change it if you got a different amount.</Text>
          <FormGrid>
            <AmountField label="Amount received" defaultValue={receiving.amount} currency={byId.get(receiving.platformId)?.currency} />
            <DateField label="Received on" />
          </FormGrid>
        </FormDialog>
      )}
    </>
  );
}
