"use client";

import { Button, Field, Input, Link, MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { useActionState } from "react";
import { requestPasswordReset } from "@/app/actions/auth";
import { AuthFrame, useFormStyles } from "@/components/AuthFrame";

export default function ForgotPasswordPage() {
  const s = useFormStyles();
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <AuthFrame
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <Link as="a" href="/login">
          Back to sign in
        </Link>
      }
    >
      {state?.message ? (
        <MessageBar intent="success">
          <MessageBarBody>{state.message}</MessageBarBody>
        </MessageBar>
      ) : (
        <form action={action} className={s.form}>
          {state?.error && (
            <MessageBar intent="error">
              <MessageBarBody>{state.error}</MessageBarBody>
            </MessageBar>
          )}
          <Field label="Email" required>
            <Input name="email" type="email" autoComplete="email" inputMode="email" autoFocus />
          </Field>
          <Button appearance="primary" type="submit" className={s.submit} disabled={pending} icon={pending ? <Spinner size="tiny" /> : undefined}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}
