"use client";

/**
 * Content → Create → Video. Cuts YouTube videos and Shorts from the Drive
 * footage library; see VideoTab.tsx. Moved here from Social on 2026-12-14;
 * /social/video redirects.
 *
 * Content has no shared toast host (Social's lived in its layout), so this page
 * keeps its own small one.
 */

import React, { useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import VideoTab from "./VideoTab";
import type { ToastFn } from "../../social/ui";

interface Toast { id: number; title: string; sub?: string; bad?: boolean }

export default function ContentVideoPage() {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const toast: ToastFn = useCallback((title, sub, bad) => {
        const id = Date.now() + Math.random();
        setToasts((t) => [...t, { id, title, sub, bad }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3800);
    }, []);

    return (
        <>
            <VideoTab toast={toast} />
            <div aria-live="polite" style={{ position: "fixed", bottom: 22, right: 22, display: "flex", flexDirection: "column", gap: 9, zIndex: 90 }}>
                <AnimatePresence>
                    {toasts.map((t) => (
                        <motion.div
                            key={t.id}
                            initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 18 }}
                            onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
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
        </>
    );
}
