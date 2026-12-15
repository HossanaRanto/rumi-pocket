"use client";

import {
  Avatar,
  Badge,
  Button,
  Hamburger,
  makeStyles,
  mergeClasses,
  Menu,
  MenuDivider,
  MenuGroup,
  MenuGroupHeader,
  MenuItem,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  NavDivider,
  NavDrawer,
  NavDrawerBody,
  NavDrawerHeader,
  NavItem,
  NavSectionHeader,
  Text,
  tokens,
  Tooltip,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowSwap20Filled,
  ArrowSwap20Regular,
  bundleIcon,
  CalendarCheckmark20Filled,
  CalendarCheckmark20Regular,
  DocumentData20Filled,
  DocumentData20Regular,
  CalendarClock20Filled,
  CalendarClock20Regular,
  ChevronDown16Regular,
  DataPie20Filled,
  DataPie20Regular,
  DocumentBulletList20Filled,
  DocumentBulletList20Regular,
  Money20Filled,
  Money20Regular,
  PeopleSwap20Filled,
  PeopleSwap20Regular,
  Person20Regular,
  ReceiptMoney20Filled,
  ReceiptMoney20Regular,
  Settings20Filled,
  Settings20Regular,
  SignOut20Regular,
  Savings20Filled,
  Savings20Regular,
  Tag20Filled,
  Tag20Regular,
  Wallet20Filled,
  Wallet20Regular,
} from "@fluentui/react-icons";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/actions/auth";
import type { PocketSummary, Role } from "@/lib/types";
import { BrandMark } from "./Brand";
import { NotificationBell } from "@/components/NotificationBell";

const Dashboard = bundleIcon(DataPie20Filled, DataPie20Regular);
const MonthEnd = bundleIcon(CalendarCheckmark20Filled, CalendarCheckmark20Regular);
const Report = bundleIcon(DocumentData20Filled, DocumentData20Regular);
const Platforms = bundleIcon(Wallet20Filled, Wallet20Regular);
const Transactions = bundleIcon(DocumentBulletList20Filled, DocumentBulletList20Regular);
const Transfers = bundleIcon(ArrowSwap20Filled, ArrowSwap20Regular);
const Budgets = bundleIcon(ReceiptMoney20Filled, ReceiptMoney20Regular);
const Expected = bundleIcon(CalendarClock20Filled, CalendarClock20Regular);
const Debts = bundleIcon(PeopleSwap20Filled, PeopleSwap20Regular);
const Cash = bundleIcon(Money20Filled, Money20Regular);
const Categories = bundleIcon(Tag20Filled, Tag20Regular);
const Plan = bundleIcon(Savings20Filled, Savings20Regular);
const SettingsIcon = bundleIcon(Settings20Filled, Settings20Regular);

const NAV = [
  { section: "Overview" },
  { href: "", label: "Dashboard", icon: <Dashboard /> },
  { href: "/cash", label: "Cash this week", icon: <Cash /> },
  { href: "/report", label: "Monthly report", icon: <Report /> },
  { section: "Money" },
  { href: "/platforms", label: "Platforms", icon: <Platforms /> },
  { href: "/transactions", label: "Transactions", icon: <Transactions /> },
  { href: "/transfers", label: "Transfers", icon: <Transfers /> },
  { href: "/expected", label: "Expected payments", icon: <Expected /> },
  { href: "/month-end", label: "Month-end fix", icon: <MonthEnd /> },
  { section: "Planning" },
  { href: "/budgets", label: "Budgets", icon: <Budgets /> },
  { href: "/plan", label: "Savings plan", icon: <Plan /> },
  { href: "/debts", label: "Debts", icon: <Debts /> },
  { href: "/categories", label: "Categories", icon: <Categories /> },
] as const;

const DRAWER_WIDTH = 260;

const useStyles = makeStyles({
  root: { display: "flex", minHeight: "100dvh" },
  drawer: {
    width: `${DRAWER_WIDTH}px`,
    height: "calc(100dvh - 24px)",
    position: "sticky",
    top: "12px",
    margin: "12px 0 12px 12px",
    flexShrink: 0,
    overflow: "hidden",
    // The server can't know the screen size: hide the side menu in CSS so phones are right from the first paint.
    "@media (max-width: 899.98px)": { display: "none" },
  },
  // The menu button and pocket name, on narrow screens only.
  narrow: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0, "@media (min-width: 900px)": { display: "none" } },
  drawerHeader: { paddingTop: "12px" },
  brand: { display: "flex", alignItems: "center", gap: "10px", padding: "4px 8px 12px" },
  pocketButton: {
    width: "100%",
    justifyContent: "space-between",
    padding: "8px 14px",
    minHeight: "52px",
    borderRadius: "16px",
    border: "1px solid rgba(36, 96, 232, 0.12)",
    backgroundImage: "linear-gradient(135deg, rgba(36, 96, 232, 0.08), rgba(139, 92, 246, 0.06))",
    ":hover": { backgroundImage: "linear-gradient(135deg, rgba(36, 96, 232, 0.13), rgba(139, 92, 246, 0.1))" },
  },
  pocketText: { display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0 },
  pocketName: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "170px" },
  main: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
  topbar: {
    position: "sticky",
    top: 0,
    zIndex: 10,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "56px",
    padding: "0 16px",
    backgroundColor: "rgba(243, 246, 252, 0.7)",
    backdropFilter: "blur(16px) saturate(160%)",
    borderBottom: "1px solid rgba(255, 255, 255, 0.8)",
    "@media (min-width: 900px)": { backgroundColor: "transparent", backdropFilter: "none", borderBottom: "none", padding: "0 32px" },
  },
  spacer: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: "1280px",
    margin: "0 auto",
    padding: "8px 16px 48px",
    "@media (min-width: 900px)": { padding: "8px 32px 48px" },
  },
  roleBadge: { marginLeft: "6px" },
});

function useIsWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

export function AppShell({
  pocketId,
  pocketName,
  role,
  pockets,
  user,
  children,
}: {
  pocketId: string;
  pocketName: string;
  role: Role;
  pockets: PocketSummary[];
  user: { fullName: string; email: string; avatarUrl?: string | null };
  children: React.ReactNode;
}) {
  const s = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const wide = useIsWide();
  const [open, setOpen] = useState(false);
  const base = `/p/${pocketId}`;

  const current = (() => {
    const rest = pathname.slice(base.length);
    if (rest.startsWith("/settings")) return "/settings";
    const match = NAV.filter((n) => "href" in n && n.href && rest.startsWith(n.href)).sort(
      (a, b) => ("href" in b ? b.href.length : 0) - ("href" in a ? a.href.length : 0),
    )[0];
    return match && "href" in match ? match.href : "";
  })();

  const go = (href: string) => {
    router.push(base + href);
    if (!wide) setOpen(false);
  };

  // Let ctrl/cmd/shift/middle clicks open a new tab; route plain clicks client-side.
  const navClick = (href: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    go(href);
  };

  return (
    <div className={s.root}>
      <NavDrawer
        className={wide ? mergeClasses("rp-glass", s.drawer) : "rp-drawer-overlay"}
        type={wide ? "inline" : "overlay"}
        open={wide || open}
        onOpenChange={(_, d) => setOpen(d.open)}
        selectedValue={current}
        aria-label="Pocket navigation"
      >
        <NavDrawerHeader className={s.drawerHeader}>
          <div className={s.brand}>
            <BrandMark size={24} />
            <Text weight="semibold">Rumi Pocket</Text>
          </div>
          <Menu positioning="below-start">
            <MenuTrigger disableButtonEnhancement>
              <Button className={s.pocketButton} appearance="subtle" icon={undefined} iconPosition="after">
                <span className={s.pocketText}>
                  <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
                    Pocket
                  </Text>
                  <Text weight="semibold" className={s.pocketName}>
                    {pocketName}
                    {role !== "owner" && (
                      <Badge size="small" appearance="tint" color={role === "viewer" ? "informative" : "brand"} className={s.roleBadge}>
                        {role}
                      </Badge>
                    )}
                  </Text>
                </span>
                <ChevronDown16Regular />
              </Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList
                checkedValues={{ pocket: [pocketId] }}
                onCheckedValueChange={(_, d) => {
                  router.push(`/p/${d.checkedItems[0]}`);
                  if (!wide) setOpen(false);
                }}
              >
                <MenuGroup>
                  <MenuGroupHeader>Switch pocket</MenuGroupHeader>
                  {pockets.map((p) => (
                    <MenuItemRadio key={p.id} name="pocket" value={p.id} secondaryContent={p.role === "owner" ? undefined : p.role}>
                      {p.name}
                    </MenuItemRadio>
                  ))}
                </MenuGroup>
                <MenuDivider />
                <MenuItem icon={<Add20Regular />} onClick={() => router.push("/pockets?new=1")}>
                  New pocket
                </MenuItem>
                <MenuItem onClick={() => router.push("/pockets")}>All pockets</MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
        </NavDrawerHeader>
        <NavDrawerBody>
          {NAV.map((n, i) =>
            "section" in n ? (
              <NavSectionHeader key={i}>{n.section}</NavSectionHeader>
            ) : (
              <NavItem key={n.href} value={n.href} icon={n.icon} href={base + n.href} onClick={navClick(n.href)}>
                {n.label}
              </NavItem>
            ),
          )}
          <NavDivider />
          <NavItem value="/settings" icon={<SettingsIcon />} href={base + "/settings"} onClick={navClick("/settings")}>
            Pocket settings
          </NavItem>
        </NavDrawerBody>
      </NavDrawer>

      <div className={s.main}>
        <header className={s.topbar}>
          <div className={s.narrow}>
            <Tooltip content="Menu" relationship="label">
              <Hamburger onClick={() => setOpen(true)} />
            </Tooltip>
            <Text weight="semibold">{pocketName}</Text>
          </div>
          <div className={s.spacer} />
          <NotificationBell />
          <Menu positioning="below-end">
            <MenuTrigger disableButtonEnhancement>
              <Button appearance="subtle" shape="circular" aria-label={`Account: ${user.fullName}`} icon={<Avatar name={user.fullName} size={28} color="colorful" image={user.avatarUrl ? { src: user.avatarUrl, alt: "" } : undefined} />} />
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuGroup>
                  <MenuGroupHeader>{user.email}</MenuGroupHeader>
                  <MenuItem icon={<Person20Regular />} onClick={() => router.push("/account")}>
                    Account
                  </MenuItem>
                  <MenuItem icon={<SignOut20Regular />} onClick={() => signOut()}>
                    Sign out
                  </MenuItem>
                </MenuGroup>
              </MenuList>
            </MenuPopover>
          </Menu>
        </header>
        <main key={pathname} className={mergeClasses("rp-page", s.content)}>
          {children}
        </main>
      </div>
    </div>
  );
}
