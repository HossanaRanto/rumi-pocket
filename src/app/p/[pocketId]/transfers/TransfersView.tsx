"use client";

import { Button, makeStyles, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, tokens, Tooltip } from "@fluentui/react-components";
import { ArrowRight16Regular, ArrowSwap20Regular, Delete20Regular } from "@fluentui/react-icons";
import { deleteTransfer } from "@/app/actions/pocket";
import { Amount, EmptyState, PageHeader, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { TransferDialog } from "./TransferDialog";

export type TransferRow = {
  id: string;
  fromId: string;
  toId: string;
  fromAmount: number;
  toAmount: number;
  fee: number;
  rate: number;
  occurredOn: string;
  note: string | null;
};

const useStyles = makeStyles({
  route: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
  muted: { color: tokens.colorNeutralForeground3 },
  right: { textAlign: "right" },
  hideSm: { "@media (max-width: 640px)": { display: "none" } },
});

export function TransfersView({ pocket, transfers }: { pocket: PocketContext; transfers: TransferRow[] }) {
  const s = useStyles();
  const { run } = useRun();
  const byId = new Map(pocket.platforms.map((p) => [p.id, p]));
  const canTransfer = pocket.platforms.filter((p) => !p.archived).length >= 2;

  return (
    <>
      <PageHeader
        title="Transfers"
        description="Moving money between your own platforms, with the exchange rate you actually got."
        actions={
          pocket.canEdit &&
          canTransfer && (
            <TransferDialog
              pocketId={pocket.id}
              platforms={pocket.platforms}
              trigger={
                <Button appearance="primary" icon={<ArrowSwap20Regular />}>
                  New transfer
                </Button>
              }
            />
          )
        }
      />
      <Surface flush>
        {transfers.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState>{canTransfer ? "No transfers yet." : "Add at least two platforms to move money between them."}</EmptyState>
          </div>
        ) : (
          <Table aria-label="Transfers">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Date</TableHeaderCell>
                <TableHeaderCell>Route</TableHeaderCell>
                <TableHeaderCell className={s.right}>Sent</TableHeaderCell>
                <TableHeaderCell className={s.right}>Received</TableHeaderCell>
                <TableHeaderCell className={s.hideSm}>Rate</TableHeaderCell>
                <TableHeaderCell style={{ width: 48 }} aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.map((t) => {
                const from = byId.get(t.fromId);
                const to = byId.get(t.toId);
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <Text className="num">{formatDate(t.occurredOn)}</Text>
                    </TableCell>
                    <TableCell>
                      <span className={s.route}>
                        <Text weight="semibold">{from?.name}</Text>
                        <ArrowRight16Regular aria-label="to" />
                        <Text weight="semibold">{to?.name}</Text>
                      </span>
                      {t.note && (
                        <Text size={200} className={s.muted} block>
                          {t.note}
                        </Text>
                      )}
                    </TableCell>
                    <TableCell style={{ justifyContent: "flex-end" }}>
                      <span style={{ textAlign: "right" }}>
                        <Amount value={t.fromAmount} currency={from?.currency ?? ""} />
                        {t.fee > 0 && (
                          <Text size={200} className={s.muted} block>
                            + fee <Amount value={t.fee} currency={from?.currency ?? ""} tone="muted" size={200} />
                          </Text>
                        )}
                      </span>
                    </TableCell>
                    <TableCell style={{ justifyContent: "flex-end" }}>
                      <Amount value={t.toAmount} currency={to?.currency ?? ""} weight="semibold" />
                    </TableCell>
                    <TableCell className={s.hideSm}>
                      <Text size={200} className={`num ${s.muted}`}>
                        {from?.currency === to?.currency ? "—" : `1 ${from?.currency} = ${Number(t.rate.toPrecision(6))} ${to?.currency}`}
                      </Text>
                    </TableCell>
                    <TableCell>
                      {pocket.canEdit && (
                        <Tooltip content="Delete transfer" relationship="label">
                          <Button
                            appearance="subtle"
                            icon={<Delete20Regular />}
                            onClick={() => confirm("Delete this transfer? Both platforms go back to their previous balances.") && run(() => deleteTransfer(pocket.id, t.id), "Transfer deleted")}
                          />
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Surface>
    </>
  );
}
