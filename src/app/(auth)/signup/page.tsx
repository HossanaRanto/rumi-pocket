"use client";

import { Button, Field, Input, Link, MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import { useActionState } from "react";
import { signUp } from "@/app/actions/auth";
import { AuthFrame, useFormStyles } from "@/components/AuthFrame";

export default function SignupPage() {
  const s = useFormStyles();
  const [state, action, pending] = useActionState(signUp, undefined);
  return (
    <AuthFrame
      title="Create your account"
      subtitle="One account can hold several pockets, and you can share a pocket with someone else."
      footer={
        <>
          Already have an account?{" "}
          <Link as="a" href="/login">
            Sign in
          </Link>
        </>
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
          <Field label="Your name" required>
            <Input name="fullName" autoComplete="name" autoFocus />
          </Field>
          <Field label="Email" required>
            <Input name="email" type="email" autoComplete="email" inputMode="email" />
          </Field>
          <Field label="Password" required hint="At least 8 characters.">
            <Input name="password" type="password" autoComplete="new-password" minLength={8} />
          </Field>
          <Field label="Confirm password" required>
            <Input name="confirm" type="password" autoComplete="new-password" minLength={8} />
          </Field>
          <Button appearance="primary" type="submit" className={s.submit} disabled={pending} icon={pending ? <Spinner size="tiny" /> : undefined}>
            Create account
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}
