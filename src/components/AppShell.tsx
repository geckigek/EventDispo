"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BrandingLogo } from "@/components/BrandingLogo";
import { Icon, type IconName } from "@/components/Icon";
import { NotificationBell, NotificationPanel, useNotifications } from "@/components/Notifications";
import { ThemeToggle } from "@/components/ThemeToggle";

type Me = { id: string; email: string; name: string; role: string; permissions?: string[]; hasVolunteer?: boolean } | null;
type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };

const ADMIN_ITEMS: NavItem[] = [
  { href: "/admin", label: "Übersicht", icon: "settings", exact: true },
  { href: "/admin/users", label: "Benutzer", icon: "user" },
  { href: "/admin/permissions", label: "Rollen & Rechte", icon: "shield" },
  { href: "/admin/smtp", label: "E-Mail (SMTP)", icon: "mail" },
  { href: "/admin/https", label: "Domain & HTTPS", icon: "lock" },
  { href: "/admin/ki", label: "KI-Anbindung", icon: "send" },
  { href: "/admin/protokoll", label: "Protokoll", icon: "list" },
  { href: "/admin/branding", label: "Branding", icon: "image" },
];

/** Seiten ohne Seitenleiste: Start, „Passwort vergessen“, Zustimmung für KI-Programme und öffentliche Links aus E-Mails. */
function isPublicPath(p: string) {
  return p === "/" || p.startsWith("/a/") || p.startsWith("/p/") || p.startsWith("/passwort-") || p.startsWith("/oauth/");
}

const mainDarkText =
  "dark:[&_h1]:text-slate-100 dark:[&_h2]:text-slate-100 dark:[&_h3]:text-slate-200 dark:[&_.text-slate-900]:text-slate-100 dark:[&_.text-slate-800]:text-slate-200 dark:[&_.text-slate-700]:text-slate-300 dark:[&_.text-slate-600]:text-slate-400";

const iconBtn = "text-slate-300 transition-colors hover:bg-white/10 hover:text-white";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<Me | "loading">("loading");
  const [version, setVersion] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/auth/me", { credentials: "include" });
    const data = await r.json();
    setUser(data.user ?? null);
    setVersion(data.version ?? null);
  }, []);

  useEffect(() => {
    load();
    setMenuOpen(false);
  }, [load, pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setUser(null);
    router.push("/login");
    router.refresh();
  }

  const me = user === "loading" ? null : user;
  const { list: notifications, markRead } = useNotifications(me !== null && !isPublicPath(pathname), pathname);
  const closeBell = useCallback(() => setBellOpen(false), []);

  function toggleBell() {
    setMenuOpen(false);
    setBellOpen(!bellOpen);
    if (!bellOpen && notifications?.news.some((n) => !n.read)) void markRead();
  }
  const bell = me && (
    <NotificationBell unread={notifications?.unread ?? 0} open={bellOpen} onClick={toggleBell} className={iconBtn} />
  );

  // Die Login-Seite bringt ihr eigenes Vollbild-Layout mit.
  if (pathname === "/login") return <>{children}</>;

  if (isPublicPath(pathname) || user === null) {
    return (
      <>
        <header className="bg-sidebar text-white">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <BrandingLogo href="/" />
            <div className="flex items-center gap-2">
              <ThemeToggle className={iconBtn} />
              {me ? (
                <Link href="/dashboard" className="btn-primary">
                  Zum Dashboard
                </Link>
              ) : (
                user === null && (
                  <Link href="/login" className="btn-primary">
                    Anmelden
                  </Link>
                )
              )}
            </div>
          </div>
        </header>
        <main className={`mx-auto max-w-6xl px-4 py-10 sm:px-6 ${mainDarkText}`}>{children}</main>
      </>
    );
  }

  const mainItems: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: "home" },
    { href: "/events", label: "Veranstaltungen", icon: "calendar" },
    ...(me?.role === "HELPER" || me?.hasVolunteer
      ? [{ href: "/meine-schichten", label: "Meine Schichten", icon: "clock" } as NavItem]
      : []),
    ...(me?.permissions?.includes("VOLUNTEERS_POOL_VIEW")
      ? [{ href: "/volunteers", label: "Helfer", icon: "users" } as NavItem]
      : []),
  ];

  const renderItem = (item: NavItem) => {
    const active = item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${
            active ? "bg-white/15 font-medium text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          <Icon name={item.icon} />
          {item.label}
        </Link>
      </li>
    );
  };

  return (
    <div className="min-h-screen lg:pl-60">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-sidebar px-4 text-white lg:hidden">
        <BrandingLogo href="/dashboard" />
        <div className="flex items-center gap-1">
          {bell}
          <button
            type="button"
            className={`p-2 ${iconBtn}`}
            aria-label="Menü öffnen"
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
            onClick={() => setMenuOpen(true)}
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>
        </div>
      </header>

      {bellOpen && <NotificationPanel list={notifications} onClose={closeBell} />}

      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} aria-hidden />
      )}

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-60 flex-col overflow-y-auto bg-sidebar text-white dark:border-r dark:border-slate-800 lg:flex ${
          menuOpen ? "flex" : "hidden"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <BrandingLogo href="/dashboard" />
          <div className="-mr-2 hidden lg:block">{bell}</div>
          <button
            type="button"
            className={`-mr-2 p-2 lg:hidden ${iconBtn}`}
            aria-label="Menü schließen"
            onClick={() => setMenuOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 px-2 py-3" aria-label="Hauptmenü">
          <ul className="space-y-0.5">{mainItems.map(renderItem)}</ul>
          {me?.role === "ADMIN" && (
            <>
              <p className="mb-2 mt-7 px-3 text-sm font-semibold text-white">Administration</p>
              <ul className="space-y-0.5">{ADMIN_ITEMS.map(renderItem)}</ul>
            </>
          )}
        </nav>

        {me && (
          <div className="flex items-center gap-1 border-t border-white/10 p-2">
            <Link href="/konto" className={`min-w-0 flex-1 px-3 py-2 ${iconBtn}`} title="Mein Konto">
              <span className="block truncate text-sm font-medium text-white">{me.name}</span>
              <span className="block truncate text-xs text-slate-400">{me.email}</span>
            </Link>
            <ThemeToggle className={iconBtn} />
            <button
              type="button"
              onClick={() => void logout()}
              className={`p-2 ${iconBtn}`}
              title="Abmelden"
              aria-label="Abmelden"
            >
              <Icon name="logout" />
            </button>
          </div>
        )}
        {me && version && (
          <a
            href={`https://github.com/geckigek/EventDispo/releases/tag/v${version}`}
            target="_blank"
            rel="noreferrer"
            title="Änderungen in dieser Version ansehen"
            className="px-5 pb-3 text-xs text-slate-400 transition-colors hover:text-white hover:underline"
          >
            Version {version}
          </a>
        )}
      </aside>

      <main className={`mx-auto max-w-[1400px] px-4 py-8 sm:px-8 ${mainDarkText}`}>{children}</main>
    </div>
  );
}
