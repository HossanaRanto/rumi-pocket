"use client";

import {
  Badge,
  Button,
  Field,
  Input,
  makeStyles,
  Menu,
  mergeClasses,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  tokens,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Archive20Regular,
  ArchiveArrowBack20Regular,
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  Calculator20Regular,
} from "@fluentui/react-icons";
import { useState } from "react";
import { createPlatform, deletePlatform, reconcilePlatform, setPlatformArchived, updatePlatform } from "@/app/actions/pocket";
import { PlatformFields } from "@/components/PlatformForm";
import { Amount, DateField, EmptyState, FormDialog, PageHeader, Surface, useRun, AmountField } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { formatAmount, toBase } from "@/lib/money";
import { PLATFORM_KIND_LABEL, PLATFORM_PURPOSE_LABEL, type Platform } from "@/lib/types";

const useStyles = makeStyles({
  totalRow: { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "8px 24px", marginBottom: "16px" },
  name: { display: "flex", alignItems: "center", gap: "10px" },
  dot: { width: "10px", height: "10px", borderRadius: "50%", flexShrink: 0 },
  right: { textAlign: "right" },
  muted: { color: tokens.colorNeutralForeground3 },
  short: { color: tokens.colorPaletteRedForeground1 },
  hideSm: { "@media (max-width: 640px)": { display: "none" } },
  archived: { opacity: 0.6 },
});

export function PlatformsView({ pocket, planned = {} }: { pocket: PocketContext; planned?: Record<string, number> }) {
  const s = useStyles();
  const { run } = useRun();
  const [editing, setEditing] = useState<Platform | null>(null);
  const [counting, setCounting] = useState<Platform | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const active = pocket.platforms.filter((p) => !p.archived);
  const archived = pocket.platforms.filter((p) => p.archived);
  const list = showArchived ? pocket.platforms : active;
  const conv = active.map((p) => toBase(p.balance, p.currency, pocket.baseCurrency, pocket.rates));
  const total = conv.reduce<number>((a, b) => a + (b ?? 0), 0);
  const missing = active.filter((_, i) => conv[i] == null).map((p) => p.currency);

  return (
    <>
      <PageHeader
        title="Platforms"
        description="Every place your money sits: bank accounts, mobile money, online accounts, cash."
        actions={
          pocket.canEdit && (
            <FormDialog
              trigger={
                <Button appearance="primary" icon={<Add20Regular />}>
                  Add platform
                </Button>
              }
              title="Add platform"
              submitLabel="Add platform"
              success="Platform added"
              onSubmit={(fd) => createPlatform(pocket.id, fd)}
            >
              <PlatformFields baseCurrency={pocket.baseCurrency} />
            </FormDialog>
          )
        }
      />

      <div className={s.totalRow}>
        <Text size={300} className={s.muted}>
          Total across {active.length} platform{active.length === 1 ? "" : "s"}
        </Text>
        <Amount value={total} currency={pocket.baseCurrency} size={700} weight="semibold" />
        {missing.length > 0 && (
          <Text size={200} className={s.muted}>
            Excludes {[...new Set(missing)].join(", ")}: no exchange rate set.
          </Text>
        )}
      </div>

      <Surface flush>
        {list.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState>Add the places you keep money, with what each holds today. Start with cash and your main account.</EmptyState>
          </div>
        ) : (
          <Table aria-label="Platforms" size="medium">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Platform</TableHeaderCell>
                <TableHeaderCell className={s.hideSm}>Type</TableHeaderCell>
                <TableHeaderCell className={s.right}>Balance</TableHeaderCell>
                <TableHeaderCell className={mergeClasses(s.right, s.hideSm)}>In {pocket.baseCurrency}</TableHeaderCell>
                <TableHeaderCell style={{ width: "48px" }} aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => (
                <TableRow key={p.id} className={p.archived ? s.archived : undefined}>
                  <TableCell>
                    <span className={s.name}>
                      <span className={s.dot} style={{ backgroundColor: p.color }} aria-hidden />
                      <span>
                        <Text weight="semibold">{p.name}</Text>
                        {p.archived && (
                          <Badge appearance="outline" size="small" style={{ marginLeft: 8 }}>
                            archived
                          </Badge>
                        )}
                        {p.kind === "cash" && p.weeklyLimit != null && (
                          <Text size={200} className={s.muted} block>
                            Limit {formatAmount(p.weeklyLimit, p.currency)} / week
                          </Text>
                        )}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className={s.hideSm}>
                    <Text className={s.muted}>
                      {PLATFORM_KIND_LABEL[p.kind]}
                      {p.purpose !== "spending" && (
                        <Badge appearance="tint" color={p.purpose === "savings" ? "success" : "brand"} size="small" style={{ marginLeft: 6 }}>
                          {PLATFORM_PURPOSE_LABEL[p.purpose]}
                        </Badge>
                      )}
                    </Text>
                  </TableCell>
                  <TableCell className={s.right} style={{ justifyContent: "flex-end" }}>
                    <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                      <Amount value={p.balance} currency={p.currency} weight="semibold" />
                      {(planned[p.id] ?? 0) > 0 && (
                        <Text
                          size={100}
                          className={mergeClasses("num", p.balance - planned[p.id] < 0 ? s.short : s.muted)}
                          title="Balance once this month's planned payments (budget lines and debt payments) are made"
                        >
                          {formatAmount(p.balance - planned[p.id], p.currency)} after planned
                        </Text>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className={mergeClasses(s.right, s.hideSm)} style={{ justifyContent: "flex-end" }}>
                    {p.currency === pocket.baseCurrency ? (
                      <Text className={s.muted}>—</Text>
                    ) : (
                      <Amount value={toBase(p.balance, p.currency, pocket.baseCurrency, pocket.rates)} currency={pocket.baseCurrency} tone="muted" />
                    )}
                  </TableCell>
                  <TableCell>
                    {pocket.canEdit && (
                      <Menu positioning="below-end">
                        <MenuTrigger disableButtonEnhancement>
                          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} aria-label={`Actions for ${p.name}`} />
                        </MenuTrigger>
                        <MenuPopover>
                          <MenuList>
                            <MenuItem icon={<Calculator20Regular />} onClick={() => setCounting(p)}>
                              Count balance
                            </MenuItem>
                            <MenuItem icon={<Edit20Regular />} onClick={() => setEditing(p)}>
                              Edit
                            </MenuItem>
                            <MenuItem
                              icon={p.archived ? <ArchiveArrowBack20Regular /> : <Archive20Regular />}
                              onClick={() => run(() => setPlatformArchived(pocket.id, p.id, !p.archived), p.archived ? "Platform restored" : "Platform archived")}
                            >
                              {p.archived ? "Restore" : "Archive"}
                            </MenuItem>
                            <MenuItem
                              icon={<Delete20Regular />}
                              onClick={() => {
                                if (confirm(`Delete ${p.name} and every transaction on it? This can't be undone. Archive it instead to keep its history.`))
                                  run(() => deletePlatform(pocket.id, p.id), "Platform deleted");
                              }}
                            >
                              Delete
                            </MenuItem>
                          </MenuList>
                        </MenuPopover>
                      </Menu>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Surface>
      {archived.length > 0 && (
        <Button appearance="transparent" onClick={() => setShowArchived((v) => !v)} style={{ marginTop: 8 }}>
          {showArchived ? "Hide archived platforms" : `Show ${archived.length} archived`}
        </Button>
      )}

      {editing && (
        <FormDialog
          key={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={`Edit ${editing.name}`}
          submitLabel="Save changes"
          success="Platform saved"
          onSubmit={(fd) => updatePlatform(pocket.id, editing.id, fd)}
        >
          <PlatformFields platform={editing} baseCurrency={pocket.baseCurrency} />
        </FormDialog>
      )}

      {counting && (
        <FormDialog
          key={counting.id}
          open
          onOpenChange={(o) => !o && setCounting(null)}
          title={`Count ${counting.name}`}
          submitLabel="Save count"
          onSubmit={async (fd) => {
            const r = await reconcilePlatform(pocket.id, counting.id, fd);
            return r;
          }}
          success="Balance updated"
        >
          <Text>
            The app expects <strong className="num">{formatAmount(counting.balance, counting.currency)}</strong>. Enter what you actually hold; the
            difference is saved as an adjustment{counting.kind === "cash" ? " and a shortfall counts toward this week's cash spending" : ""}.
          </Text>
          <AmountField name="counted" label="Amount you hold now" currency={counting.currency} />
          <DateField />
          <Field label="Note">
            <Input name="note" placeholder="Optional, e.g. small purchases I forgot to log" />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
