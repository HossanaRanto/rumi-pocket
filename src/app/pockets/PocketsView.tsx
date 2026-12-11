"use client";

import { Badge, Button, Field, Input, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { Add20Regular, ChevronRight20Regular } from "@fluentui/react-icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPocket } from "@/app/actions/pocket";
import { SimpleShell } from "@/components/SimpleShell";
import { FormDialog, PageHeader } from "@/components/ui";
import { COMMON_CURRENCIES } from "@/lib/money";
import type { PocketSummary } from "@/lib/types";

const useStyles = makeStyles({
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    overflow: "hidden",
  },
  item: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    minHeight: "64px",
    padding: "12px 20px",
    border: "none",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    background: "transparent",
    textAlign: "left",
    cursor: "pointer",
    font: "inherit",
    color: "inherit",
    ":hover": { backgroundColor: tokens.colorSubtleBackgroundHover },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "-2px" },
  },
  grow: { flex: 1, display: "flex", flexDirection: "column", gap: "2px" },
  meta: { color: tokens.colorNeutralForeground3 },
});

export function PocketsView({ pockets, startOpen }: { pockets: PocketSummary[]; startOpen: boolean }) {
  const s = useStyles();
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);

  return (
    <SimpleShell>
      <PageHeader
        title="Your pockets"
        description="A pocket is one set of money: yours, a household's, a project's. Share a pocket to let someone view or edit it."
        actions={
          <Button appearance="primary" icon={<Add20Regular />} onClick={() => setOpen(true)}>
            New pocket
          </Button>
        }
      />
      {pockets.length > 0 && (
        <ul className={mergeClasses("rp-glass rp-rise", s.list)}>
          {pockets.map((p) => (
            <li key={p.id}>
              <button className={s.item} onClick={() => router.push(`/p/${p.id}`)}>
                <span className={s.grow}>
                  <Text weight="semibold" size={400}>
                    {p.name}
                  </Text>
                  <Text size={200} className={s.meta}>
                    Totals in {p.baseCurrency}
                  </Text>
                </span>
                <Badge appearance="tint" color={p.role === "owner" ? "brand" : p.role === "editor" ? "success" : "informative"}>
                  {p.role === "owner" ? "Owner" : p.role === "editor" ? "Editor" : "Viewer"}
                </Badge>
                <ChevronRight20Regular />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="New pocket"
        submitLabel="Create pocket"
        success="Pocket created"
        onSubmit={async (fd) => {
          const r = await createPocket(fd);
          if (r.ok && r.data) router.push(`/p/${r.data}/platforms`);
          return r;
        }}
      >
        <Field label="Name" required hint="For example: Personal, Household, Freelance.">
          <Input name="name" autoFocus defaultValue={pockets.length ? "" : "Personal"} />
        </Field>
        <Field label="Report currency" hint="Dashboards total every platform in this currency, using rates you set.">
          <Select name="baseCurrency" defaultValue="MGA">
            {COMMON_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c === "MGA" ? "MGA (Ariary)" : c}
              </option>
            ))}
          </Select>
        </Field>
      </FormDialog>
    </SimpleShell>
  );
}
