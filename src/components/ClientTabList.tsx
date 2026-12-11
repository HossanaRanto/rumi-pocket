"use client";

import { TabList, type TabListProps } from "@fluentui/react-components";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Fluent's TabList uses Tabster, which inserts hidden focus helpers into the DOM
 * before React hydrates streamed content, causing a hydration mismatch. Render it
 * on the client only, with a same-height placeholder on the server.
 */
export function ClientTabList(props: TabListProps) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) return <div className={props.className} style={{ height: props.size === "small" ? 32 : 44 }} aria-hidden />;
  return <TabList {...props} />;
}
