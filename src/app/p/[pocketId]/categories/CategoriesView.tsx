"use client";

import { ClientTabList } from "@/components/ClientTabList";
import { Button, Field, Input, makeStyles, mergeClasses, Tab, Text, tokens, Tooltip } from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { Add20Regular, Delete20Regular, Edit20Regular, SubtractSquareMultiple20Regular } from "@fluentui/react-icons";
import { useState } from "react";
import { deleteCategory, saveCategory } from "@/app/actions/pocket";
import { PLATFORM_COLORS } from "@/components/PlatformForm";
import { EmptyState, FormDialog, PageHeader, Surface, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import type { Category } from "@/lib/types";

const useStyles = makeStyles({
  list: { listStyle: "none", margin: 0, padding: 0 },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minHeight: "48px",
    padding: "4px 12px 4px 20px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  sub: { paddingLeft: "48px", backgroundColor: tokens.colorNeutralBackground1 },
  swatch: { width: "12px", height: "12px", borderRadius: tokens.borderRadiusSmall, flexShrink: 0 },
  grow: { flex: 1, minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  tabs: { marginBottom: "12px" },
});

type Editing = { category?: Category; parentId?: string | null } | null;

export function CategoriesView({ pocket }: { pocket: PocketContext }) {
  const s = useStyles();
  const { run } = useRun();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [editing, setEditing] = useState<Editing>(null);
  const top = pocket.categories.filter((c) => c.kind === kind && !c.parentId);

  const remove = (c: Category) => {
    const subs = pocket.categories.filter((x) => x.parentId === c.id).length;
    const msg = subs
      ? `Delete ${c.name} and its ${subs} sub-categories? Transactions keep their amounts but lose this category.`
      : `Delete ${c.name}? Transactions keep their amounts but lose this category.`;
    if (confirm(msg)) run(() => deleteCategory(pocket.id, c.id), "Category deleted");
  };

  const Actions = ({ c }: { c: Category }) =>
    pocket.canEdit ? (
      <>
        {!c.parentId && (
          <Tooltip content={`Add sub-category to ${c.name}`} relationship="label">
            <Button appearance="subtle" icon={<SubtractSquareMultiple20Regular />} onClick={() => setEditing({ parentId: c.id })} />
          </Tooltip>
        )}
        <Tooltip content="Edit" relationship="label">
          <Button appearance="subtle" icon={<Edit20Regular />} onClick={() => setEditing({ category: c })} />
        </Tooltip>
        <Tooltip content="Delete" relationship="label">
          <Button appearance="subtle" icon={<Delete20Regular />} onClick={() => remove(c)} />
        </Tooltip>
      </>
    ) : null;

  const editCat = editing?.category;
  const parentId = editCat ? editCat.parentId : editing?.parentId ?? null;

  return (
    <>
      <PageHeader
        title="Categories"
        description="Group spending and income. A category can hold sub-categories, like Food › Groceries."
        actions={
          pocket.canEdit && (
            <Button appearance="primary" icon={<Add20Regular />} onClick={() => setEditing({})}>
              New category
            </Button>
          )
        }
      />
      <ClientTabList selectedValue={kind} onTabSelect={(_, d) => setKind(d.value as "expense" | "income")} className={s.tabs}>
        <Tab value="expense">Expenses</Tab>
        <Tab value="income">Income</Tab>
      </ClientTabList>
      <Surface flush>
        {top.length === 0 ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState>No {kind} categories yet.</EmptyState>
          </div>
        ) : (
          <ul className={s.list}>
            {top.map((c) => (
              <li key={c.id}>
                <div className={s.row}>
                  <span className={s.swatch} style={{ backgroundColor: c.color }} aria-hidden />
                  <Text weight="semibold" className={s.grow}>
                    {c.name}
                  </Text>
                  <Actions c={c} />
                </div>
                <ul className={s.list}>
                  {pocket.categories
                    .filter((x) => x.parentId === c.id)
                    .map((x) => (
                      <li key={x.id} className={mergeClasses(s.row, s.sub)}>
                        <Text className={s.grow}>{x.name}</Text>
                        <Actions c={x} />
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Surface>

      {editing && (
        <FormDialog
          key={editCat?.id ?? `new-${parentId}`}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editCat ? `Edit ${editCat.name}` : parentId ? "New sub-category" : "New category"}
          submitLabel={editCat ? "Save changes" : "Create category"}
          success={editCat ? "Category saved" : "Category created"}
          onSubmit={(fd) => saveCategory(pocket.id, editCat?.id ?? null, fd)}
        >
          <Field label="Name" required>
            <Input name="name" defaultValue={editCat?.name} autoFocus />
          </Field>
          <input type="hidden" name="kind" value={editCat?.kind ?? kind} />
          <Field label="Inside" hint="Leave as top level, or pick a parent to make it a sub-category.">
            <Select name="parentId" defaultValue={parentId ?? ""} disabled={!!editCat && pocket.categories.some((x) => x.parentId === editCat.id)}>
              <option value="">Top level</option>
              {top
                .filter((c) => c.id !== editCat?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Colour">
            <Select name="color" defaultValue={editCat?.color ?? PLATFORM_COLORS[0]}>
              {PLATFORM_COLORS.map((c, i) => (
                <option key={c} value={c} data-swatch={c}>
                  {["Blue", "Green", "Red", "Purple", "Orange", "Teal", "Gold", "Grey"][i]}
                </option>
              ))}
            </Select>
          </Field>
        </FormDialog>
      )}
    </>
  );
}
