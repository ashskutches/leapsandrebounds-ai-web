"use client";

/**
 * Social Studio's shared state, held by layout.tsx so it survives moving between
 * the Studio's pages.
 *
 * Social was one page with an in-page tab strip, so this all lived in page.tsx's
 * component and every tab read it from props. The tabs are routes now (see the
 * note in layout.tsx), and a Next layout stays mounted across its child routes,
 * so the state moved up into it rather than being refetched per page. That is
 * what keeps "Draft post" on an idea landing on the Posts page with that draft
 * already open, and a toast raised on one page still showing on the next.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useRole } from "@/app/lib/useRole";
import { useResearch, type ResearchState } from "./StatusStrip";
import { usePosts, type PostsState } from "./PostsTab";
import type { Post } from "./api";
import type { ToastFn } from "./ui";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL ?? "http://localhost:3001";

// ── The social feeds, and which half of the problem each one solves ──────────
// A write credential and a read credential fail separately: a working Instagram
// read token says nothing about whether a post can ship, and vice versa. The
// registry does not model that distinction, so it is declared here.
export const FEED_ROLE: Record<string, { role: "write" | "read"; label: string; ab: string }> = {
    upload_post:     { role: "write", label: "Upload-Post",          ab: "UP" },
    instagram_graph: { role: "read",  label: "Instagram Graph API",  ab: "IG" },
    facebook_page:   { role: "read",  label: "Facebook Page",        ab: "FB" },
    tiktok:          { role: "read",  label: "TikTok Business",      ab: "TT" },
    youtube_data:    { role: "read",  label: "YouTube Data API",     ab: "YT" },
};

export interface Integration {
    id: string;
    name: string;
    display_name: string;
    status: string;
    credentials_ok: boolean;
    env_vars: string[] | null;
    notes: string | null;
}

export const feedOk = (f: Integration | undefined) => f?.status === "active" && !!f?.credentials_ok;

export interface FeedsState {
    write: Integration[];
    read: Integration[];
    loading: boolean;
    error: string | null;
    reload: () => Promise<void>;
}

export interface Toast { id: number; title: string; sub?: string; bad?: boolean }

interface Studio {
    me: string | undefined;
    toast: ToastFn;
    toasts: Toast[];
    dismissToast: (id: number) => void;
    research: ResearchState;
    posts: PostsState;
    feeds: FeedsState;
    /** Bumped when research lands new ideas, so the Ideas list refetches. */
    ideasVersion: number;
    selectedPost: string | null;
    setSelectedPost: (id: string | null) => void;
    focusIdea: string | null;
    openPost: (p: Post | string) => void;
    openCreative: (ideaId: string) => void;
    goIdeas: () => void;
}

const Ctx = createContext<Studio | null>(null);

export function useStudio(): Studio {
    const s = useContext(Ctx);
    if (!s) throw new Error("useStudio outside the Social layout");
    return s;
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const { user } = useRole();
    const me = user?.username ?? undefined;

    // Toasts
    const [toasts, setToasts] = useState<Toast[]>([]);
    const toast: ToastFn = useCallback((title, sub, bad) => {
        const id = Date.now() + Math.random();
        setToasts((t) => [...t, { id, title, sub, bad }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3800);
    }, []);
    const dismissToast = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);

    const [ideasVersion, setIdeasVersion] = useState(0);
    const bumpIdeas = useCallback(() => setIdeasVersion((v) => v + 1), []);
    const research = useResearch(me, toast, bumpIdeas);
    const posts = usePosts();
    const [selectedPost, setSelectedPost] = useState<string | null>(null);
    const [focusIdea, setFocusIdea] = useState<string | null>(null);

    const openPost = useCallback((p: Post | string) => {
        if (typeof p !== "string") posts.upsert(p);
        setSelectedPost(typeof p === "string" ? p : p.id);
        router.push("/social/posts");
    }, [posts, router]);

    const openCreative = useCallback((ideaId: string) => {
        setFocusIdea(ideaId);
        router.push("/social/creative");
    }, [router]);

    const goIdeas = useCallback(() => router.push("/social/ideas"), [router]);

    // Live registry state. Read by Connections and the Dashboard's platform table.
    const [feedRows, setFeedRows] = useState<Integration[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`${BOT_URL}/admin/integrations`);
            if (!res.ok) throw new Error(`API returned ${res.status}`);
            const data = await res.json();
            const rows: Integration[] = Array.isArray(data) ? data : (data.integrations ?? data.data ?? []);
            setFeedRows(rows.filter((r) => Boolean(FEED_ROLE[r.name])));
        } catch (e: unknown) {
            // Report the failure rather than rendering an empty board, which would
            // read identically to "no social feeds exist".
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void reload(); }, [reload]);

    const feeds = useMemo<FeedsState>(() => ({
        write: feedRows.filter((f) => FEED_ROLE[f.name]?.role === "write"),
        read:  feedRows.filter((f) => FEED_ROLE[f.name]?.role === "read"),
        loading, error, reload,
    }), [feedRows, loading, error, reload]);

    const value: Studio = {
        me, toast, toasts, dismissToast, research, posts, feeds, ideasVersion,
        selectedPost, setSelectedPost, focusIdea, openPost, openCreative, goIdeas,
    };
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
