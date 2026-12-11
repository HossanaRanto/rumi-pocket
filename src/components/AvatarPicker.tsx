"use client";

import { Avatar, Button, makeStyles, Spinner, Text, tokens } from "@fluentui/react-components";
import { Camera20Regular, Delete20Regular } from "@fluentui/react-icons";
import { useRef, useState, useTransition } from "react";
import { removeAvatar, uploadAvatar } from "@/app/actions/auth";
import { useNotify } from "@/components/ui";

const SIZE = 512; // stored picture: SIZE × SIZE WebP
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

const useStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "20px", flexWrap: "wrap" },
  actions: { display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-start" },
  row: { display: "flex", gap: "8px", flexWrap: "wrap" },
  muted: { color: tokens.colorNeutralForeground3 },
  ring: { borderRadius: "50%", boxShadow: "0 0 0 3px #fff, 0 0 0 5px rgba(36, 96, 232, 0.35)" },
});

/** Crop the picture to a centred square and shrink it, in the browser, before uploading. */
async function toSquareWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(SIZE, side);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.86));
  if (!blob) throw new Error("This browser couldn't prepare the picture.");
  return blob;
}

export function AvatarPicker({ name, url }: { name: string; url: string | null }) {
  const s = useStyles();
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(url);
  const [pending, start] = useTransition();

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return notify("Choose an image file.", "error");
    if (file.size > MAX_INPUT_BYTES) return notify("That file is over 15 MB. Choose a smaller picture.", "error");
    start(async () => {
      try {
        const blob = await toSquareWebp(file);
        const fd = new FormData();
        fd.set("avatar", new File([blob], "avatar.webp", { type: "image/webp" }));
        const r = await uploadAvatar(fd);
        if (!r.ok) return notify(r.error, "error");
        setCurrent(r.url);
        notify("Profile picture saved");
      } catch (e) {
        notify(e instanceof Error ? e.message : "Couldn't read that picture. Try a JPG or PNG.", "error");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  };

  const onRemove = () =>
    start(async () => {
      const r = await removeAvatar();
      if (!r.ok) return notify(r.error, "error");
      setCurrent(null);
      notify("Profile picture removed");
    });

  return (
    <div className={s.root}>
      <span className={s.ring}>
        <Avatar name={name} size={96} color="colorful" image={current ? { src: current, alt: "" } : undefined} />
      </span>
      <div className={s.actions}>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => onFile(e.target.files?.[0])}
          aria-label="Choose a profile picture"
        />
        <div className={s.row}>
          <Button appearance="primary" icon={pending ? <Spinner size="tiny" /> : <Camera20Regular />} disabled={pending} onClick={() => input.current?.click()}>
            {current ? "Change picture" : "Upload picture"}
          </Button>
          {current && (
            <Button icon={<Delete20Regular />} disabled={pending} onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
        <Text size={200} className={s.muted}>
          JPG, PNG or WebP. It&apos;s cropped to a square. People you share a pocket with see it.
        </Text>
      </div>
    </div>
  );
}
