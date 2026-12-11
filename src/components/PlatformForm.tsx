"use client";

import { Field, Input, Text, tokens } from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { useState } from "react";
import { COMMON_CURRENCIES } from "@/lib/money";
import { PLATFORM_KIND_LABEL, PLATFORM_PURPOSE_LABEL, type Platform, type PlatformKind, type PlatformPurpose } from "@/lib/types";
import { AmountField, FormGrid } from "./ui";

export const PLATFORM_COLORS = ["#0f6cbd", "#107c10", "#c50f1f", "#8764b8", "#ca5010", "#038387", "#986f0b", "#616161"];

export function PlatformFields({ platform, baseCurrency, defaultKind = "mobile_money" }: { platform?: Platform; baseCurrency: string; defaultKind?: PlatformKind }) {
  const [kind, setKind] = useState<PlatformKind>(platform?.kind ?? defaultKind);
  const [cur, setCur] = useState(platform?.currency ?? baseCurrency);
  return (
    <>
      <Field label="Name" required hint="For example: MVola, Payoneer, BNI account, Wallet.">
        <Input name="name" defaultValue={platform?.name} autoFocus={!platform} />
      </Field>
      <FormGrid>
        <Field label="Type" required>
          <Select name="kind" value={kind} onChange={(_, d) => setKind(d.value as PlatformKind)}>
            {(Object.keys(PLATFORM_KIND_LABEL) as PlatformKind[]).map((k) => (
              <option key={k} value={k}>
                {PLATFORM_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Currency" required>
          <Input name="currency" value={cur} onChange={(_, d) => setCur(d.value.toUpperCase())} list="currency-list" maxLength={5} />
          <datalist id="currency-list">
            {COMMON_CURRENCIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
      </FormGrid>
      <Field
        label="What is it for?"
        hint="The savings plan keeps everyday-spending platforms above your safety floor and moves the rest to savings or investment platforms."
      >
        <Select name="purpose" defaultValue={platform?.purpose ?? "spending"}>
          {(Object.keys(PLATFORM_PURPOSE_LABEL) as PlatformPurpose[]).map((k) => (
            <option key={k} value={k}>
              {PLATFORM_PURPOSE_LABEL[k]}
            </option>
          ))}
        </Select>
      </Field>
      <AmountField
        name="openingBalance"
        label={platform ? "Opening balance" : "Current balance"}
        currency={cur}
        defaultValue={platform?.openingBalance ?? ""}
        required={false}
        hint={
          platform
            ? "What it held before the first transaction you recorded. To fix today's balance, use Count balance instead."
            : "What this platform holds today. Transactions you add later move it up or down."
        }
      />
      {kind === "cash" && (
        <AmountField
          name="weeklyLimit"
          label="Weekly spending limit"
          currency={cur}
          defaultValue={platform?.weeklyLimit ?? ""}
          required={false}
          hint="The most you want to spend from this cash each week (Monday to Sunday)."
        />
      )}
      <Field label="Colour">
        <Select name="color" defaultValue={platform?.color ?? PLATFORM_COLORS[0]}>
          {PLATFORM_COLORS.map((c, i) => (
            <option key={c} value={c} data-swatch={c}>
              {["Blue", "Green", "Red", "Purple", "Orange", "Teal", "Gold", "Grey"][i]}
            </option>
          ))}
        </Select>
      </Field>
      <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
        Different currency from {baseCurrency}? Set its rate in Pocket settings so totals include it.
      </Text>
    </>
  );
}
