"use client";

import { Skeleton, SkeletonItem } from "@fluentui/react-components";

export default function Loading() {
  return (
    <Skeleton aria-label="Loading" style={{ display: "grid", gap: 16, paddingTop: 24 }}>
      <SkeletonItem size={32} style={{ width: 240 }} />
      <SkeletonItem size={128} />
      <SkeletonItem size={128} />
    </Skeleton>
  );
}
