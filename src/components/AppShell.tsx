"use client";
/**
 * The frame around every signed-in page: the logo, two destinations, and who is
 * signed in. Version 2 has two screens, so the navigation is two links and is
 * not built to scroll, collapse or nest.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ImagePlus, LayoutDashboard, LogOut } from "lucide-react";
import { TTL, invalidate, useCachedUrl } from "@/app/lib/api";

interface Me { role: string | null; user: { username?: string; globalName?: string; avatarUrl?: string | null } | null }

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/studio", label: "Image Studio", icon: ImagePlus },
] as const;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me, loading } = useCachedUrl<Me>("/api/auth/me", TTL.list);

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
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="side-link" aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>
              <Icon size={20} /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="side-foot">
          {loading ? (
            <div className="side-user" aria-busy="true"><span className="skeleton" /><div style={{ flex: 1 }}><div className="skeleton" style={{ height: 14, width: "70%" }} /></div></div>
          ) : (
            <div className="side-user">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {me?.user?.avatarUrl ? <img src={me.user.avatarUrl} alt="" /> : <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
              <div style={{ minWidth: 0 }}><strong>{name}</strong><small>{me?.role ?? ""}</small></div>
            </div>
          )}
          <button type="button" className="btn btn-sm" onClick={() => void signOut()}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>
      <div className="main"><div className="main-panel">{children}</div></div>
    </div>
  );
}
