"use client";

import { Button, makeStyles, Text, tokens } from "@fluentui/react-components";
import { ArrowLeft20Regular, SignOut20Regular } from "@fluentui/react-icons";
import { useRouter } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { BrandMark } from "./Brand";

const useStyles = makeStyles({
  top: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "48px",
    padding: "0 16px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  spacer: { flex: 1 },
  content: { maxWidth: "880px", margin: "0 auto", padding: "8px 16px 48px" },
});

/** Header for pages outside a pocket (pocket list, account). */
export function SimpleShell({ children, back }: { children: React.ReactNode; back?: string }) {
  const s = useStyles();
  const router = useRouter();
  return (
    <>
      <header className={s.top}>
        {back ? (
          <Button appearance="subtle" icon={<ArrowLeft20Regular />} onClick={() => router.push(back)}>
            Back
          </Button>
        ) : (
          <BrandMark size={24} />
        )}
        <Text weight="semibold">Rumi Pocket</Text>
        <div className={s.spacer} />
        <Button appearance="subtle" icon={<SignOut20Regular />} onClick={() => signOut()}>
          Sign out
        </Button>
      </header>
      <main className={s.content}>{children}</main>
    </>
  );
}
