"use client";

import { Button, MessageBar, MessageBarBody } from "@fluentui/react-components";
import { AuthFrame } from "@/components/AuthFrame";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AuthFrame title="Something went wrong" subtitle="The page couldn't load. Your data is safe.">
      <MessageBar intent="error">
        <MessageBarBody>{error.message || "Unexpected error"}</MessageBarBody>
      </MessageBar>
      <Button appearance="primary" onClick={reset}>
        Try again
      </Button>
    </AuthFrame>
  );
}
