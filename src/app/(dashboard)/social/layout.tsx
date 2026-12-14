"use client";

/**
 * Social Studio.
 *
 * The daily workspace for the social media manager (teammate tier; "/social" is
 * in TEAMMATE_PATHS in lib/access.ts). It replaced a Google Sheets routine:
 * research appended image concepts to a sheet and a separate agent made images
 * from the rows.
 *
 * ## Navigation: groups, two levels, real routes
 *
 * This was one page with seven tabs in a single strip (Ideas, Posts, Creative,
 * Video, Insights, Connections, Performance), switched by ?tab=. Seven in a row
 * is a pile: the three that are one job sat beside a setup page and a mock. It
 * now follows Content's layout: Dashboard first, Insights last, and the pages
 * that are one workflow grouped under one name.
 *
 * - **Dashboard** (`/social/dashboard`; `/social` redirects there):
 *   Overview (what is waiting, what went out, what is coming; DashboardTab.tsx)
 *   and Performance (GA4, against last year and the prior period;
 *   PerformanceTab.tsx).
 * - **Create**: Ideas → Posts → Creative, the one workflow of turning a
 *   researched idea into an approved post. Ideas is the group's landing page.
 *   Approval goes through the EXISTING `/admin/tasks/:id/approve|reject`, via
 *   the `/api/bot` proxy that stamps who approved.
 * - **YouTube** (`/social/youtube/*`, 2026-12-14): Performance (channel,
 *   uploads, website traffic from YouTube; YouTubePerformance.tsx), Ideas,
 *   Create (edit plans and renders) and Settings (connections, footage
 *   library, watchlist). The video tool's pieces are youtube/parts.tsx.
 *   /social/video and /content/video redirect to YouTube → Create.
 * - **Connections**: reads the LIVE registry at GET /admin/integrations.
 * - **Insights**: the same InsightsBoard every space renders.
 *
 * Each page is its own route, as Command Center's tabs became (584e59a): a
 * refresh, back/forward and a shared link all land where they should. Old
 * `/social?tab=` links are redirected by middleware (LEGACY_SOCIAL_TABS).
 * State the pages share (research, posts, the registry, toasts, which post or
 * idea to open) lives in studio.tsx, held here so it survives navigation.
 *
 * All Studio calls (reads and writes) live in api.ts and go through `/api/bot`.
 * Copy rules the server enforces are mirrored client side in lint.ts.
 */

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
    Share2, BarChart3, Link2, Lightbulb, PenLine, Image as ImageIcon, Sparkles, Wand2, LayoutDashboard, TrendingUp, Youtube, Clapperboard, Settings,
} from "lucide-react";
import SectionTabs, { tabSlug } from "@/components/SectionTabs";
import SectionOwner from "@/components/SectionOwner";
import StatusStrip from "./StatusStrip";
import { StudioProvider, useStudio } from "./studio";

type Icon = React.ComponentType<{ size?: number | string; color?: string }>;

interface Tab { href: string; label: string; icon: Icon; hint: string }

interface Group {
    id: string;
    label: string;
    icon: Icon;
    color: string;
    /** The page this group lands on when its name is clicked. */
    href: string;
    tabs: Tab[];
}

const GROUPS: Group[] = [
    {
        id: "dashboard", label: "Dashboard", icon: BarChart3, color: "#f5a840", href: "/social/dashboard",
        tabs: [
            { href: "/social/dashboard",             label: "Overview",    icon: LayoutDashboard, hint: "What is waiting on you, what went out, and what is coming up" },
            { href: "/social/dashboard/performance", label: "Performance", icon: TrendingUp,      hint: "What social sends to the website, against the same weeks last year and the period before" },
        ],
    },
    {
        id: "create", label: "Create", icon: Wand2, color: "#a78bfa", href: "/social/ideas",
        tabs: [
            { href: "/social/ideas",    label: "Ideas",    icon: Sparkles,  hint: "Researched ideas, ranked. Draft a post or make images from any of them" },
            { href: "/social/posts",    label: "Posts",    icon: PenLine,   hint: "Write, edit and send for approval. Nothing goes out until someone presses Approve" },
            { href: "/social/creative", label: "Creative", icon: ImageIcon, hint: "Images made from an idea's visual brief, cropped for each platform" },
        ],
    },
    {
        id: "youtube", label: "YouTube", icon: Youtube, color: "#ef4444", href: "/social/youtube/performance",
        tabs: [
            { href: "/social/youtube/performance", label: "Performance", icon: TrendingUp, hint: "The channel, what was published, and what YouTube sends to the website, against last year" },
            { href: "/social/youtube/ideas",       label: "Ideas",       icon: Sparkles,   hint: "What is breaking out on YouTube in our niche and next door, and video ideas built from it" },
            { href: "/social/youtube/create",      label: "Create",      icon: Clapperboard, hint: "Review and approve edit plans, render to Drive, find a moment. Nothing publishes" },
            { href: "/social/youtube/settings",    label: "Settings",    icon: Settings,   hint: "What YouTube is connected to, the footage library, and the competitor watchlist" },
        ],
    },
    { id: "connections", label: "Connections", icon: Link2, color: "#10b981", href: "/social/connections", tabs: [] },
    // Last, as in every space: the decision queue an agent files into, not a
    // tool you reach for while working.
    { id: "insights", label: "Insights", icon: Lightbulb, color: "#e98d20", href: "/social/insights", tabs: [] },
];

/** The group a path belongs to. /social itself is Dashboard; otherwise the longest matching href wins. */
function activeGroup(pathname: string): Group {
    const dashboard = GROUPS[0]!;
    if (pathname === "/social") return dashboard;
    const hits = GROUPS.flatMap((g) => [g.href, ...g.tabs.map((t) => t.href)]
        .filter((h) => h !== "/social" && (pathname === h || pathname.startsWith(h + "/")))
        .map((h) => ({ g, len: h.length })));
    return hits.sort((a, b) => b.len - a.len)[0]?.g ?? dashboard;
}

export default function SocialLayout({ children }: { children: React.ReactNode }) {
    return (
        <StudioProvider>
            <Shell>{children}</Shell>
        </StudioProvider>
    );
}

function Shell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { research, posts, feeds, toasts, dismissToast, toast } = useStudio();
    const current = activeGroup(pathname);
    // Longest match: /social/dashboard is a prefix of /social/dashboard/performance.
    const activeTab = current.tabs
        .filter((t) => pathname === t.href || pathname.startsWith(t.href + "/"))
        .sort((a, b) => b.href.length - a.href.length)[0];
    const showSecondRow = current.tabs.length > 1;

    const waiting = posts.posts.filter((p) => p.status === "in_review").length;
    const drafts = posts.posts.filter((p) => p.status === "draft" || p.status === "changes_requested").length;
    const badge: Record<string, number | undefined> = {
        create: waiting || undefined,
        connections: feeds.write.length + feeds.read.length || undefined,
    };
    const tabBadge: Record<string, number | undefined> = { "/social/posts": waiting || drafts || undefined };

    // Research status is about Ideas; it has nothing to say on Connections or Insights.
    const showStrip = current.id === "dashboard" || current.id === "create";

    return (
        <div style={{ maxWidth: 1260 }}>
            {/* Whose department this is. Social has no SectionAgentPanel, so the
                owner strip is mounted directly. */}
            <SectionOwner sectionId="social" sectionName="Social" accentColor="#f5a840" />

            {/* ── Head ───────────────────────────────────────────────────── */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 18 }}>
                <div style={{
                    width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                    background: "linear-gradient(145deg, var(--accent-amber), var(--accent-orange))",
                    display: "grid", placeItems: "center",
                }}>
                    <Share2 size={19} color="#1a1a1c" />
                </div>
                <div style={{ flexGrow: 1, minWidth: 260 }}>
                    <h1 style={{ fontSize: 25, fontWeight: 700, margin: 0, letterSpacing: "-0.015em" }}>Social Studio</h1>
                    <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "4px 0 0", maxWidth: "68ch" }}>
                        Fresh ideas, drafts and images in one place. Nothing goes out until someone presses Approve.
                    </p>
                </div>
            </div>

            {showStrip && <StatusStrip research={research} toast={toast} />}

            {/* ── Group strip ────────────────────────────────────────────── */}
            <SectionTabs
                items={GROUPS.map((g) => ({ href: g.href, label: g.label, icon: g.icon, color: g.color, id: `social-group-${g.id}`, badge: badge[g.id] }))}
                pathname={pathname}
                idPrefix="social"
                activeHref={current.href}
                size="md"
                style={{
                    borderBottom: showSecondRow ? "none" : "1px solid rgba(255,255,255,0.05)",
                    marginBottom: showSecondRow ? 0 : "1.5rem",
                }}
            />

            {/* ── Second row: the pages in this group ────────────────────── */}
            {showSecondRow && (
                <div style={{
                    display: "flex", gap: "1.1rem", flexWrap: "wrap", alignItems: "center",
                    borderBottom: "1px solid rgba(255,255,255,0.05)",
                    padding: "0.55rem 0.15rem 0.75rem", marginBottom: "0.5rem",
                }}>
                    {current.tabs.map((t, i) => {
                        const active = t.href === activeTab?.href;
                        const Icon = t.icon;
                        const count = tabBadge[t.href];
                        return (
                            <React.Fragment key={t.href}>
                                {/* The arrows say these are steps of one job, in order. */}
                                {i > 0 && current.id === "create" && <span aria-hidden style={{ color: "rgba(184,180,174,.25)", fontSize: 11, marginLeft: -6, marginRight: -6 }}>→</span>}
                                <Link
                                    href={t.href}
                                    id={`social-nav-${tabSlug(t.label)}`}
                                    style={{
                                        display: "inline-flex", alignItems: "center", gap: "0.35rem",
                                        color: active ? "#f1f5f9" : "#64748b",
                                        fontSize: 12.5, fontWeight: active ? 700 : 500, textDecoration: "none",
                                        borderBottom: active ? `2px solid ${current.color}` : "2px solid transparent",
                                        paddingBottom: "0.2rem", transition: "all 0.15s",
                                    }}
                                >
                                    <Icon size={13} color={active ? current.color : "#64748b"} />
                                    {t.label}
                                    {count !== undefined && (
                                        <span style={{
                                            fontSize: 10, fontWeight: 700, padding: "0 6px", borderRadius: 20,
                                            background: waiting ? "rgba(245,158,11,.22)" : "rgba(255,255,255,.06)",
                                            color: waiting ? "#f59e0b" : "var(--text-secondary)",
                                        }}>{count}</span>
                                    )}
                                </Link>
                            </React.Fragment>
                        );
                    })}
                </div>
            )}

            {activeTab && (
                <p style={{ color: "#475569", fontSize: 11.5, marginBottom: "1.25rem" }}>{activeTab.hint}</p>
            )}

            <motion.div key={pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                {children}
            </motion.div>

            {/* ── Toasts ─────────────────────────────────────────────────── */}
            <div aria-live="polite" style={{ position: "fixed", bottom: 22, right: 22, display: "flex", flexDirection: "column", gap: 9, zIndex: 90 }}>
                <AnimatePresence>
                    {toasts.map((t) => (
                        <motion.div
                            key={t.id}
                            initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 18 }}
                            onClick={() => dismissToast(t.id)}
                            style={{
                                background: "var(--bg-darker)", border: "1px solid var(--border)",
                                borderLeft: `3px solid ${t.bad ? "#f43f5e" : "#22c55e"}`,
                                borderRadius: 8, padding: "11px 16px", minWidth: 230, maxWidth: 380, cursor: "pointer",
                                boxShadow: "0 12px 34px rgba(0,0,0,.55)",
                            }}
                        >
                            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{t.title}</div>
                            {t.sub && <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>{t.sub}</div>}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </div>
    );
}
