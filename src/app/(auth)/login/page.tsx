import { Suspense } from "react";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { discordConfig } from "@/app/lib/discord";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Which sign-in options exist is decided from the environment at request time,
 * so the browser learns only "there is a password option", never what backs it.
 */
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const discord = discordConfig() !== null;
  const password = Boolean(process.env.DASHBOARD_PASSWORD || process.env.ADMIN_PASSWORD);

  return (
    <main className="auth">
      <section className="auth-form">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.png" alt="Leaps & Rebounds" width={716} height={216} />
        <Suspense fallback={null}>
          <LoginForm discord={discord} password={password} />
        </Suspense>
        <p className="auth-foot">For the Leaps &amp; Rebounds team. If you cannot sign in, ask an admin to add you on Discord.</p>
      </section>

      <aside className="auth-art" aria-hidden="true">
        <svg className="auth-bounce" viewBox="0 0 600 120" fill="none" preserveAspectRatio="xMinYMin meet">
          <path d="M10 110 C 40 10, 110 10, 140 110 C 170 10, 240 10, 270 110 C 300 20, 350 6, 392 30" stroke="currentColor" strokeWidth="3" strokeDasharray="10 9" strokeLinecap="round" />
          <circle cx="410" cy="26" r="16" fill="var(--brand)" />
        </svg>
        <blockquote>Make a product photo or a finished post in a couple of minutes, with the rebounder exactly as it is.</blockquote>
        <ul>
          <li><Check size={18} /> Pick what you are making and press Quick create.</li>
          <li><Check size={18} /> The rebounder is copied from real product photos.</li>
          <li><Check size={18} /> Add your words on a canvas, then export.</li>
        </ul>
      </aside>
    </main>
  );
}
