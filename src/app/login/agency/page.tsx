import React from "react";
import { AgencyLoginForm } from "./AgencyLoginForm";

/**
 * Agency sign-in. Under /login, so the middleware already treats it as public.
 * force-dynamic for the same reason as /login: whether AGENCY_PASSWORD is set is
 * runtime configuration, and a prerender would bake in the build-time answer.
 */
export const dynamic = "force-dynamic";

export default function AgencyLoginPage() {
    const configured = Boolean(process.env.AGENCY_PASSWORD);

    return (
        <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            fontFamily: "'Montserrat', -apple-system, sans-serif",
            position: "relative",
            overflow: "hidden",
            background: "var(--bg-base)",
        }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src="/lrb-hero-banner.png"
                alt=""
                aria-hidden="true"
                style={{
                    position: "absolute", inset: 0, width: "100%", height: "100%",
                    objectFit: "cover", objectPosition: "center",
                    opacity: 0.12,
                    pointerEvents: "none",
                }}
            />
            <div style={{
                position: "absolute", inset: 0,
                background: "radial-gradient(ellipse at center, transparent 0%, rgba(26,26,28,0.85) 100%)",
                pointerEvents: "none",
            }} />
            <AgencyLoginForm configured={configured} />
        </div>
    );
}
