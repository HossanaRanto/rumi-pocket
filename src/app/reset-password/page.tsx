"use client";

import { Button, Field, Input, MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { useActionState } from "react";
import { updatePassword } from "@/app/actions/auth";
import { AuthFrame, useFormStyles } from "@/components/AuthFrame";

export default function ResetPasswordPage() {
  const s = useFormStyles();
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <AuthFrame title="Choose a new password" subtitle="You'll stay signed in on this device afterwards.">
      <form action={action} className={s.form}>
        {state?.error && (
          <MessageBar intent="error">
            <MessageBarBody>{state.error}</MessageBarBody>
          </MessageBar>
        )}
        <Field label="New password" required hint="At least 8 characters.">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} autoFocus />
        </Field>
        <Field label="Confirm new password" required>
          <Input name="confirm" type="password" autoComplete="new-password" minLength={8} />
        </Field>
        <Button appearance="primary" type="submit" className={s.submit} disabled={pending} icon={pending ? <Spinner size="tiny" /> : undefined}>
          Save password
        </Button>
      </form>
    </AuthFrame>
  );
}
