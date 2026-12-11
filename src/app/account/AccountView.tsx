"use client";

import { Button, Field, Input, makeStyles, MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { useActionState } from "react";
import { updatePassword, updateProfile } from "@/app/actions/auth";
import { AvatarPicker } from "@/components/AvatarPicker";
import { SimpleShell } from "@/components/SimpleShell";
import { PageHeader, Surface } from "@/components/ui";

const useStyles = makeStyles({
  stack: { display: "flex", flexDirection: "column", gap: "16px" },
  form: { display: "flex", flexDirection: "column", gap: "14px", maxWidth: "420px" },
});

export function AccountView({ user }: { user: { email: string; fullName: string; avatarUrl: string | null } }) {
  const s = useStyles();
  const [profileState, profileAction, profilePending] = useActionState(updateProfile, undefined);
  const [pwState, pwAction, pwPending] = useActionState(updatePassword, undefined);

  return (
    <SimpleShell back="/">
      <PageHeader title="Account" description={user.email} />
      <div className={s.stack}>
        <Surface title="Profile picture">
          <AvatarPicker name={user.fullName} url={user.avatarUrl} />
        </Surface>
        <Surface title="Profile">
          <form action={profileAction} className={s.form}>
            {profileState?.error && (
              <MessageBar intent="error">
                <MessageBarBody>{profileState.error}</MessageBarBody>
              </MessageBar>
            )}
            {profileState?.message && (
              <MessageBar intent="success">
                <MessageBarBody>{profileState.message}</MessageBarBody>
              </MessageBar>
            )}
            <Field label="Name" hint="People you share a pocket with see this name.">
              <Input name="fullName" defaultValue={user.fullName} />
            </Field>
            <div>
              <Button type="submit" appearance="primary" disabled={profilePending} icon={profilePending ? <Spinner size="tiny" /> : undefined}>
                Save name
              </Button>
            </div>
          </form>
        </Surface>
        <Surface title="Password">
          <form action={pwAction} className={s.form}>
            <input type="hidden" name="stay" value="1" />
            {pwState?.error && (
              <MessageBar intent="error">
                <MessageBarBody>{pwState.error}</MessageBarBody>
              </MessageBar>
            )}
            {pwState?.message && (
              <MessageBar intent="success">
                <MessageBarBody>{pwState.message}</MessageBarBody>
              </MessageBar>
            )}
            <Field label="New password" hint="At least 8 characters.">
              <Input name="password" type="password" autoComplete="new-password" minLength={8} />
            </Field>
            <Field label="Confirm new password">
              <Input name="confirm" type="password" autoComplete="new-password" minLength={8} />
            </Field>
            <div>
              <Button type="submit" appearance="primary" disabled={pwPending} icon={pwPending ? <Spinner size="tiny" /> : undefined}>
                Change password
              </Button>
            </div>
          </form>
        </Surface>
      </div>
    </SimpleShell>
  );
}
