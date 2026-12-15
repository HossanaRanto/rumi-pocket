"use client";

import { Field, Input, Radio, RadioGroup } from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { useState } from "react";
import { saveTransaction } from "@/app/actions/pocket";
import type { Category, Platform, Tx } from "@/lib/types";
import { AmountField, CategorySelect, DateField, FormDialog, FormGrid, PlatformSelect } from "./ui";

export type BudgetItemOption = { id: string; label: string; currency: string; platformId: string };

export function TransactionDialog({
  pocketId,
  platforms,
  categories,
  budgetItems = [],
  tx,
  trigger,
  open,
  onOpenChange,
  defaultKind = "expense",
  defaultPlatformId,
  defaultBudgetItemId,
  lockKind,
  defaultDescription,
  defaultCategoryId,
  defaultDate,
  title,
  amountHint,
  descriptionPlaceholder,
  fallbackDescription,
}: {
  pocketId: string;
  platforms: Platform[];
  categories: Category[];
  budgetItems?: BudgetItemOption[];
  tx?: Tx;
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  defaultKind?: "income" | "expense";
  defaultPlatformId?: string;
  defaultBudgetItemId?: string;
  lockKind?: boolean;
  defaultDescription?: string;
  defaultCategoryId?: string | null;
  defaultDate?: string;
  title?: string;
  amountHint?: string;
  descriptionPlaceholder?: string;
  /** Saved as the description when it is left empty. */
  fallbackDescription?: string;
}) {
  const [kind, setKind] = useState<"income" | "expense">((tx?.kind as "income" | "expense") ?? defaultKind);
  const initialPlatform = tx?.platformId ?? defaultPlatformId ?? platforms.find((p) => !p.archived)?.id ?? "";
  const [platformId, setPlatformId] = useState(initialPlatform);
  const platform = platforms.find((p) => p.id === platformId);
  const matchingItems = budgetItems.filter((b) => !platform || b.currency === platform.currency);

  return (
    <FormDialog
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? (tx ? "Edit transaction" : kind === "income" ? "Add income" : "Add expense")}
      submitLabel={tx ? "Save changes" : kind === "income" ? "Add income" : "Add expense"}
      success={tx ? "Transaction saved" : kind === "income" ? "Income added" : "Expense added"}
      onSubmit={(fd) => {
        if (fallbackDescription && !String(fd.get("description") ?? "").trim()) fd.set("description", fallbackDescription);
        return saveTransaction(pocketId, tx?.id ?? null, fd);
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      {!lockKind && !tx && (
        <RadioGroup layout="horizontal" value={kind} onChange={(_, d) => setKind(d.value as "income" | "expense")} aria-label="Type">
          <Radio value="expense" label="Expense" />
          <Radio value="income" label="Income" />
        </RadioGroup>
      )}
      <FormGrid>
        <AmountField currency={platform?.currency} defaultValue={tx ? Math.abs(tx.amount) : undefined} hint={amountHint} />
        <DateField defaultValue={tx?.occurredOn ?? defaultDate} />
      </FormGrid>
      <PlatformSelect platforms={platforms} defaultValue={initialPlatform} onChange={setPlatformId} label={kind === "income" ? "Received on" : "Paid from"} />
      <Field label="Description">
        <Input name="description" defaultValue={tx?.description ?? defaultDescription ?? ""} placeholder={descriptionPlaceholder ?? (kind === "income" ? "e.g. Client payment" : "e.g. Market, taxi")} />
      </Field>
      <CategorySelect categories={categories} kind={kind} defaultValue={tx?.categoryId ?? defaultCategoryId} />
      {kind === "expense" && (
        <Field
          label="Budget line"
          hint="Link it to a planned expense, or add it to the budget as unplanned: it's counted as spent without being planned."
        >
          <Select name="budgetItemId" defaultValue={tx?.budgetItemId ?? defaultBudgetItemId ?? ""}>
            <option value="">Not in the budget</option>
            <option value="unplanned">Unplanned: add to this month&apos;s budget</option>
            {matchingItems.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </FormDialog>
  );
}
