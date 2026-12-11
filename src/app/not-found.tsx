"use client";

import { Button } from "@fluentui/react-components";
import { AuthFrame } from "@/components/AuthFrame";

export default function NotFound() {
  return (
    <AuthFrame title="Not found" subtitle="This page doesn't exist, or the pocket isn't shared with your account.">
      <Button appearance="primary" as="a" href="/pockets">
        Go to your pockets
      </Button>
    </AuthFrame>
  );
}
