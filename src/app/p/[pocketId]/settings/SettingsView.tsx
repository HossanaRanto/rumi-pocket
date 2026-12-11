"use client";

import {
  Avatar,
  Button,
  Field,
  Input,
  makeStyles,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  tokens,
  Tooltip,
} from "@fluentui/react-components";
import { Select } from "@/components/GlassSelect";
import { Delete20Regular, PersonAdd20Regular } from "@fluentui/react-icons";
import { useState, useTransition } from "react";
import {
  deleteExchangeRate,
  deletePocket,
  leavePocket,
  removeMember,
  setExchangeRate,
  setMemberRole,
  sharePocket,
  updatePocket,
} from "@/app/actions/pocket";
import { FormDialog, FormGrid, PageHeader, Surface, useNotify, useRun } from "@/components/ui";
import type { PocketContext } from "@/lib/data";
import { COMMON_CURRENCIES } from "@/lib/money";
import type { Role } from "@/lib/types";

export type Member = { userId: string; role: Role; email: string; name: string; avatarUrl: string | null };

const useStyles = makeStyles({
  stack: { display: "flex", flexDirection: "column", gap: "16px", maxWidth: "880px" },
  form: { display: "flex", flexDirection: "column", gap: "14px", maxWidth: "480px" },
  muted: { color: tokens.colorNeutralForeground3 },
  person: { display: "flex", alignItems: "center", gap: "10px", padding: "6px 0" },
  rateForm: { display: "grid", gridTemplateColumns: "120px minmax(0, 220px) auto", alignItems: "end", gap: "12px", marginTop: "12px", "@media (max-width: 520px)": { gridTemplateColumns: "1fr 1fr" } },
  danger: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" },
});

export function SettingsView({ pocket, members, me }: { pocket: PocketContext; members: Member[]; me: string }) {
  const s = useStyles();
  const { run } = useRun();
  const notify = useNotify();
  const [pending, start] = useTransition();
  const [rateFormKey, setRateFormKey] = useState(0);
  const isOwner = pocket.role === "owner";
  const foreign = [...new Set(pocket.platforms.map((p) => p.currency).filter((c) => c !== pocket.baseCurrency))];
  const rateCurrencies = [...new Set([...foreign, ...Object.keys(pocket.rates)])];

  return (
    <>
      <PageHeader title="Pocket settings" description={`You are ${pocket.role === "owner" ? "the owner" : `an ${pocket.role === "editor" ? "editor" : "viewer"}`} of this pocket.`} />
      <div className={s.stack}>
        <Surface title="General">
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const r = await updatePocket(pocket.id, fd);
                notify(r.ok ? "Pocket saved" : r.error, r.ok ? "success" : "error");
              });
            }}
          >
            <Field label="Name">
              <Input name="name" defaultValue={pocket.name} disabled={!isOwner} />
            </Field>
            <Field label="Report currency" hint="Dashboards and totals are shown in this currency.">
              <Select name="baseCurrency" defaultValue={pocket.baseCurrency} disabled={!isOwner}>
                {[...new Set([pocket.baseCurrency, ...COMMON_CURRENCIES])].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            {isOwner && (
              <div>
                <Button appearance="primary" type="submit" disabled={pending} icon={pending ? <Spinner size="tiny" /> : undefined}>
                  Save
                </Button>
              </div>
            )}
          </form>
        </Surface>

        <Surface title="Exchange rates">
          <Text className={s.muted} block>
            How much one unit is worth in {pocket.baseCurrency}. You set these yourself; they&apos;re only used to add everything up. Transfers keep the rate you
            entered for each one.
          </Text>
          {rateCurrencies.length > 0 && (
            <Table aria-label="Exchange rates" size="small" style={{ marginTop: 12, maxWidth: 480 }}>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Currency</TableHeaderCell>
                  <TableHeaderCell>1 unit =</TableHeaderCell>
                  <TableHeaderCell style={{ width: 48 }} aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rateCurrencies.map((c) => (
                  <TableRow key={c}>
                    <TableCell>{c}</TableCell>
                    <TableCell>
                      {pocket.rates[c] ? (
                        <Text className="num">
                          {pocket.rates[c].toLocaleString("fr-FR", { maximumFractionDigits: 6 })} {pocket.baseCurrency}
                        </Text>
                      ) : (
                        <Text style={{ color: tokens.colorPaletteRedForeground1 }}>not set</Text>
                      )}
                    </TableCell>
                    <TableCell>
                      {pocket.canEdit && pocket.rates[c] && (
                        <Tooltip content={`Remove ${c} rate`} relationship="label">
                          <Button appearance="subtle" size="small" icon={<Delete20Regular />} onClick={() => run(() => deleteExchangeRate(pocket.id, c), "Rate removed")} />
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {pocket.canEdit && (
            <form
              key={rateFormKey}
              className={s.rateForm}
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                start(async () => {
                  const r = await setExchangeRate(pocket.id, fd);
                  notify(r.ok ? "Rate saved" : r.error, r.ok ? "success" : "error");
                  if (r.ok) setRateFormKey((k) => k + 1);
                });
              }}
            >
              <Field label="Currency">
                <Input name="currency" defaultValue={rateCurrencies.find((c) => !pocket.rates[c]) ?? ""} list="rate-currencies" maxLength={5} />
              </Field>
              <datalist id="rate-currencies">
                {[...new Set([...rateCurrencies, ...COMMON_CURRENCIES])].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <Field label={`Worth in ${pocket.baseCurrency}`}>
                <Input name="rate" inputMode="decimal" className="num" placeholder="e.g. 4650" />
              </Field>
              <Button type="submit" disabled={pending}>
                Save rate
              </Button>
            </form>
          )}
        </Surface>

        <Surface
          title="People with access"
          action={
            isOwner && (
              <FormDialog
                trigger={<Button icon={<PersonAdd20Regular />}>Share</Button>}
                title="Share this pocket"
                submitLabel="Share"
                success="Access given"
                onSubmit={(fd) => sharePocket(pocket.id, fd)}
              >
                <Text>They need a Rumi Pocket account. Your other pockets stay private.</Text>
                <FormGrid>
                  <Field label="Their account email" required>
                    <Input name="email" type="email" autoFocus />
                  </Field>
                  <Field label="Access">
                    <Select name="role" defaultValue="viewer">
                      <option value="viewer">Viewer: can see everything</option>
                      <option value="editor">Editor: can also add and change</option>
                    </Select>
                  </Field>
                </FormGrid>
              </FormDialog>
            )
          }
        >
          <Table aria-label="Members" size="small">
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.userId}>
                  <TableCell>
                    <span className={s.person}>
                      <Avatar name={m.name} size={32} color="colorful" image={m.avatarUrl ? { src: m.avatarUrl, alt: "" } : undefined} />
                      <span>
                        <Text weight="semibold" block>
                          {m.name}
                          {m.userId === me ? " (you)" : ""}
                        </Text>
                        <Text size={200} className={s.muted}>
                          {m.email}
                        </Text>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell style={{ width: 200 }}>
                    {isOwner && m.role !== "owner" ? (
                      <Select
                        size="small"
                        value={m.role}
                        aria-label={`Access for ${m.name}`}
                        onChange={(_, d) => run(() => setMemberRole(pocket.id, m.userId, d.value as Role), "Access changed")}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                      </Select>
                    ) : (
                      <Text>{m.role === "owner" ? "Owner" : m.role === "editor" ? "Editor" : "Viewer"}</Text>
                    )}
                  </TableCell>
                  <TableCell style={{ width: 48 }}>
                    {isOwner && m.role !== "owner" && (
                      <Tooltip content={`Remove ${m.name}`} relationship="label">
                        <Button
                          appearance="subtle"
                          size="small"
                          icon={<Delete20Regular />}
                          onClick={() => confirm(`Remove ${m.name}'s access to this pocket?`) && run(() => removeMember(pocket.id, m.userId), "Access removed")}
                        />
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Surface>

        <Surface title={isOwner ? "Delete pocket" : "Leave pocket"}>
          <div className={s.danger}>
            <Text className={s.muted}>
              {isOwner
                ? "Deletes the pocket with every platform, transaction, budget and debt in it, for everyone it's shared with. This can't be undone."
                : "You'll lose access until the owner shares it again."}
            </Text>
            {isOwner ? (
              <Button
                onClick={() => {
                  const typed = prompt(`Type the pocket name (${pocket.name}) to delete it for good.`);
                  if (typed === pocket.name) run(() => deletePocket(pocket.id));
                }}
              >
                Delete pocket
              </Button>
            ) : (
              <Button onClick={() => confirm("Leave this pocket?") && run(() => leavePocket(pocket.id))}>Leave pocket</Button>
            )}
          </div>
        </Surface>
      </div>
    </>
  );
}
