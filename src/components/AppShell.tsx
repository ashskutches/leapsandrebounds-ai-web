"use client";
/**
 * The frame around every signed-in page: the logo, the destinations, and who is
 * signed in. Version 2 has a handful of screens, so the navigation is a short
 * list of links and is not built to scroll, collapse or nest.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronsUpDown, Clapperboard, ImagePlus, Images, LayoutDashboard, LogOut, Megaphone, type LucideIcon } from "lucide-react";
import { TTL, invalidate, useCached, useCachedUrl } from "@/app/lib/api";
import LeaveWarning from "./LeaveWarning";
import { StudioDone, useStudioActivity } from "./StudioActivity";

interface Me { role: string | null; user: { id?: string; username?: string; globalName?: string; avatarUrl?: string | null } | null }

const NAV: { href: string; label: string; icon: LucideIcon; badge?: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/studio", label: "Image Studio", icon: ImagePlus },
  { href: "/videos", label: "Video Studio", icon: Clapperboard, badge: "In progress" },
  { href: "/library", label: "Library", icon: Images },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone, badge: "In progress" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me, loading } = useCachedUrl<Me>("/api/auth/me", TTL.list);

  // The library shows once the API has it.
  const { data: options } = useCached<{ features?: { library?: boolean } }>("/admin/studio/options", TTL.options);
  const nav = NAV.filter(n => n.href !== "/library" || options?.features?.library);
  const activity = useStudioActivity(me?.user?.id);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("pointerdown", onDown); window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [menuOpen]);

  const name = me?.user?.globalName || me?.user?.username || "Team member";
  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    invalidate(); // nothing read under this sign-in is kept for the next one
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="shell">
      <aside className="side">
        <Link href="/dashboard" className="side-logo" aria-label="Leaps & Rebounds, dashboard">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.png" alt="Leaps & Rebounds" width={716} height={216} />
        </Link>
        <nav className="side-nav" aria-label="Main">
          {nav.map(({ href, label, icon: Icon, badge }) => (
            <Link key={href} href={href} className="side-link" aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>
              <Icon size={20} /><span>{label}</span>
              {badge && <span className="side-badge">{badge}</span>}
              {href === "/studio" && activity.count > 0 && <span className="side-count" aria-label={`${activity.count} batch${activity.count === 1 ? "" : "es"} running`}>{activity.count}</span>}
            </Link>
          ))}
        </nav>
        <div className="side-foot" ref={menuRef}>
          {menuOpen && (
            <div className="side-menu" role="menu">
              <p>Signed in as {name}{me?.role ? `, ${me.role}` : ""}</p>
              <button type="button" role="menuitem" onClick={() => void signOut()}><LogOut size={16} /> Sign out</button>
            </div>
          )}
          {loading ? (
            <div className="side-user" aria-busy="true"><span className="skeleton" /><div style={{ flex: 1 }}><div className="skeleton" style={{ height: 14, width: "70%" }} /></div></div>
          ) : (
            <button type="button" className="side-user-btn side-user" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {me?.user?.avatarUrl ? <img src={me.user.avatarUrl} alt="" /> : <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
              <div style={{ minWidth: 0, flex: 1 }}><strong>{name}</strong><small>{me?.role ?? ""}</small></div>
              <ChevronsUpDown size={15} />
            </button>
          )}
        </div>
      </aside>
      <div className="main"><div className="main-panel">{children}</div></div>
      <LeaveWarning />
      {activity.done && <StudioDone row={activity.done} onClose={activity.dismiss} />}
    </div>
  );
}
