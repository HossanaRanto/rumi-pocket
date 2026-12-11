"use client";

import {
  Button,
  CounterBadge,
  makeStyles,
  mergeClasses,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Spinner,
  Switch,
  Text,
  tokens,
} from "@fluentui/react-components";
import {
  Alert20Regular,
  CheckmarkCircle20Filled,
  ErrorCircle20Filled,
  Info20Filled,
  Warning20Filled,
} from "@fluentui/react-icons";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { fetchNotifications, markNotificationsRead } from "@/app/actions/notifications";
import { formatShortDate } from "@/lib/dates";
import type { AppNotification, NotificationTone } from "@/lib/notifications";

const REFRESH_MS = 5 * 60 * 1000;
const DEVICE_KEY = "rp-notify-device";
const SHOWN_KEY = "rp-notified";

const useStyles = makeStyles({
  surface: {
    width: "min(400px, calc(100vw - 24px))",
    padding: 0,
    borderRadius: "20px",
    overflow: "hidden",
  },
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    padding: "14px 16px 10px 18px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  list: { maxHeight: "min(60vh, 460px)", overflowY: "auto", padding: "6px" },
  item: {
    display: "grid",
    gridTemplateColumns: "20px 1fr auto",
    gap: "10px",
    alignItems: "start",
    width: "100%",
    padding: "10px 12px",
    border: "none",
    borderRadius: "14px",
    background: "transparent",
    textAlign: "left",
    font: "inherit",
    color: "inherit",
    cursor: "pointer",
    transition: "background-color 140ms ease",
    ":hover": { backgroundColor: "rgba(36, 96, 232, 0.06)" },
    ":focus-visible": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "-2px" },
  },
  unread: { backgroundColor: "rgba(36, 96, 232, 0.05)" },
  text: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  meta: { color: tokens.colorNeutralForeground3 },
  dot: { width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#2460e8", marginTop: "6px" },
  section: { padding: "8px 12px 4px", color: tokens.colorNeutralForeground3 },
  empty: { padding: "32px 20px", textAlign: "center", color: tokens.colorNeutralForeground3 },
  foot: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    padding: "8px 12px 10px 16px",
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  bellWrap: { position: "relative", display: "inline-flex" },
  badge: { position: "absolute", top: "0", right: "0", pointerEvents: "none" },
});

const TONE: Record<NotificationTone, { icon: React.ReactElement; color: string }> = {
  danger: { icon: <ErrorCircle20Filled />, color: "#d92d4a" },
  warning: { icon: <Warning20Filled />, color: "#d97706" },
  info: { icon: <Info20Filled />, color: "#2460e8" },
  success: { icon: <CheckmarkCircle20Filled />, color: "#0f9d6b" },
};

/** Browser notification support, read without touching `window` during server rendering. */
const subscribeNothing = () => () => {};
function useDeviceSupport() {
  return useSyncExternalStore(
    subscribeNothing,
    () => typeof window !== "undefined" && "Notification" in window,
    () => false,
  );
}

function readShown(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}
function saveShown(keys: Set<string>) {
  localStorage.setItem(SHOWN_KEY, JSON.stringify([...keys].slice(-400)));
}

export function NotificationBell() {
  const s = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, startLoading] = useTransition();
  const supported = useDeviceSupport();
  const [deviceOn, setDeviceOn] = useState(false);
  const deviceOnRef = useRef(false);

  useEffect(() => {
    // Read the saved preference once, after mount (localStorage isn't available on the server).
    const on = localStorage.getItem(DEVICE_KEY) === "1" && "Notification" in window && Notification.permission === "granted";
    deviceOnRef.current = on;
    queueMicrotask(() => setDeviceOn(on));
  }, []);

  /** Show unread notifications this device hasn't shown yet, as system notifications. */
  const showOnDevice = useCallback(
    (list: AppNotification[]) => {
      if (!deviceOnRef.current || Notification.permission !== "granted") return;
      const shown = readShown();
      const fresh = list.filter((n) => !n.read && !shown.has(n.key));
      for (const n of fresh.slice(0, 3)) {
        const sys = new Notification(n.title, { body: n.body, tag: n.key, icon: "/icon.svg" });
        sys.onclick = () => {
          window.focus();
          router.push(n.href);
          sys.close();
        };
      }
      if (fresh.length > 3) new Notification("Rumi Pocket", { body: `${fresh.length - 3} more notifications`, tag: "rp-more", icon: "/icon.svg" });
      for (const n of fresh) shown.add(n.key);
      saveShown(shown);
    },
    [router],
  );

  // Several triggers can fire together (page change, focus, dev double effects): fetch at most every 3 s.
  const lastFetch = useRef(0);
  const refresh = useCallback(() => {
    const now = Date.now();
    if (now - lastFetch.current < 3000) return;
    lastFetch.current = now;
    startLoading(async () => {
      try {
        const list = await fetchNotifications();
        setItems(list);
        showOnDevice(list);
      } catch {
        // Offline or signed out: keep what we had.
      }
    });
  }, [showOnDevice]);

  // Refresh on every page change, when the tab comes back, and every few minutes.
  useEffect(() => {
    refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    const onFocus = () => document.visibilityState === "visible" && refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  const unread = (items ?? []).filter((n) => !n.read);
  const read = (items ?? []).filter((n) => n.read).slice(0, 15);
  const multiPocket = new Set((items ?? []).map((n) => n.pocketId)).size > 1;

  const markRead = (keys: string[]) => {
    if (!keys.length) return;
    setItems((prev) => prev?.map((n) => (keys.includes(n.key) ? { ...n, read: true } : n)) ?? prev);
    void markNotificationsRead(keys);
  };

  const openItem = (n: AppNotification) => {
    markRead([n.key]);
    setOpen(false);
    router.push(n.href);
  };

  const toggleDevice = async (on: boolean) => {
    if (!supported) return;
    if (on) {
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") {
        setDeviceOn(false);
        return;
      }
      // Don't replay everything already listed: only new ones from now on.
      const shown = readShown();
      for (const n of items ?? []) shown.add(n.key);
      saveShown(shown);
      new Notification("Notifications are on", { body: "Rumi Pocket will tell you here about payments due and limits reached.", icon: "/icon.svg" });
    }
    localStorage.setItem(DEVICE_KEY, on ? "1" : "0");
    deviceOnRef.current = on;
    setDeviceOn(on);
  };

  const renderItem = (n: AppNotification) => (
    <button key={n.key} type="button" className={mergeClasses(s.item, !n.read && s.unread)} onClick={() => openItem(n)}>
      <span style={{ color: TONE[n.tone].color, display: "flex", marginTop: 1 }} aria-hidden>
        {TONE[n.tone].icon}
      </span>
      <span className={s.text}>
        <Text weight={n.read ? "regular" : "semibold"}>{n.title}</Text>
        <Text size={200}>{n.body}</Text>
        <Text size={100} className={s.meta}>
          {[multiPocket ? n.pocketName : null, formatShortDate(n.date)].filter(Boolean).join(" · ")}
        </Text>
      </span>
      {!n.read ? <span className={s.dot} aria-label="Unread" /> : <span />}
    </button>
  );

  return (
    <Popover open={open} onOpenChange={(_, d) => setOpen(d.open)} positioning={{ position: "below", align: "end", offset: 8 }} withArrow={false}>
      <PopoverTrigger disableButtonEnhancement>
        <span className={s.bellWrap}>
          <Button
            appearance="subtle"
            shape="circular"
            icon={<Alert20Regular />}
            aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}
          />
          {unread.length > 0 && <CounterBadge className={s.badge} count={unread.length} size="small" color="danger" overflowCount={9} aria-hidden />}
        </span>
      </PopoverTrigger>
      <PopoverSurface className={mergeClasses("rp-glass", s.surface)} aria-label="Notifications">
        <div className={s.head}>
          <Text weight="semibold" size={400}>
            Notifications
          </Text>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {loading && <Spinner size="extra-tiny" aria-label="Refreshing" />}
            {unread.length > 0 && (
              <Button size="small" appearance="subtle" onClick={() => markRead(unread.map((n) => n.key))}>
                Mark all as read
              </Button>
            )}
          </span>
        </div>
        <div className={s.list}>
          {items === null ? (
            <div className={s.empty}>
              <Spinner size="small" label="Loading" />
            </div>
          ) : items.length === 0 ? (
            <div className={s.empty}>
              <Text>You&apos;re all caught up. Payments due, late money and limits will show up here.</Text>
            </div>
          ) : (
            <>
              {unread.length > 0 && read.length > 0 && (
                <Text size={200} weight="semibold" className={s.section} block>
                  New
                </Text>
              )}
              {unread.map(renderItem)}
              {read.length > 0 && (
                <Text size={200} weight="semibold" className={s.section} block>
                  Earlier
                </Text>
              )}
              {read.map(renderItem)}
            </>
          )}
        </div>
        {supported && (
          <div className={s.foot}>
            <Text size={200}>Also show them on this device</Text>
            <Switch checked={deviceOn} onChange={(_, d) => void toggleDevice(d.checked)} aria-label="Show notifications on this device" />
          </div>
        )}
      </PopoverSurface>
    </Popover>
  );
}
