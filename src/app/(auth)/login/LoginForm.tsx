"use client";

import { Button, Field, Input, Link, MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { useActionState } from "react";
import { signIn } from "@/app/actions/auth";
import { AuthFrame, useFormStyles } from "@/components/AuthFrame";

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const s = useFormStyles();
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <AuthFrame
      title="Sign in"
      subtitle="Your pockets, platforms and budgets in one place."
      footer={
        <>
          New here?{" "}
          <Link as="a" href="/signup">
            Create an account
          </Link>
        </>
      }
    >
      <form action={action} className={s.form}>
        <input type="hidden" name="next" value={next} />
        {linkError && !state?.error && (
          <MessageBar intent="warning">
            <MessageBarBody>That link has expired or was already used. Request a new one.</MessageBarBody>
          </MessageBar>
        )}
        {state?.error && (
          <MessageBar intent="error">
            <MessageBarBody>{state.error}</MessageBarBody>
          </MessageBar>
        )}
        <Field label="Email" required>
          <Input name="email" type="email" autoComplete="email" inputMode="email" autoFocus />
        </Field>
        <Field label="Password" required>
          <Input name="password" type="password" autoComplete="current-password" />
        </Field>
        <div className={s.row}>
          <Link as="a" href="/forgot-password">Forgot password?</Link>
        </div>
        <Button appearance="primary" type="submit" className={s.submit} disabled={pending} icon={pending ? <Spinner size="tiny" /> : undefined}>
          Sign in
        </Button>
      </form>
    </AuthFrame>
  );
}
