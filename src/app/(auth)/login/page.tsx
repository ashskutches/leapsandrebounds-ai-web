import { Suspense } from "react";
import type { Metadata } from "next";
import { Bot, Gauge, Sparkles, UserCheck } from "lucide-react";
import { discordConfig } from "@/app/lib/discord";
import { loginConfigured } from "@/app/lib/logins";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Which sign-in options exist is decided from the environment at request time,
 * so the browser learns only "there is a password option", never what backs it.
 */
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const discord = discordConfig() !== null;
  const password = loginConfigured();

  return (
    <main className="auth">
      <aside className="auth-art" aria-hidden="true">
        <div className="auth-art-top"><span>Leaps &amp; Rebounds</span><span>AI workspace</span></div>
        {/* The bounce from the logo: three arcs landing on one line, the ball at the top of the last. It has its own
            space above the words, so it never runs behind them. */}
        <svg className="auth-bounce" viewBox="0 0 560 300" fill="none" preserveAspectRatio="xMidYMax meet">
          <line x1="8" y1="288" x2="552" y2="288" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <path d="M24 288 Q 112 -30 200 288 Q 284 40 368 288 Q 430 110 492 124" stroke="rgba(255,255,255,0.62)" strokeWidth="3" strokeDasharray="0.1 13" strokeLinecap="round" />
          <circle cx="492" cy="124" r="26" fill="#e88d1f" opacity="0.18" />
          <circle cx="492" cy="124" r="14" fill="#e88d1f" />
        </svg>
        <div className="auth-art-body">
          <div className="auth-flow">
            <span><Bot size={15} /> Agents plan</span><i />
            <span><Sparkles size={15} /> Agents create</span><i />
            <span><Gauge size={15} /> Scored</span><i />
            <span className="is-you"><UserCheck size={15} /> You approve</span>
          </div>
          <h2>Agents do the <em>busywork</em><br />You make the call.</h2>
          <p>Content, campaigns and checks run on automation. Every post waits for a person before it goes anywhere.</p>
        </div>
      </aside>

      <section className="auth-form">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.png" alt="Leaps & Rebounds" width={716} height={216} />
        <Suspense fallback={null}>
          <LoginForm discord={discord} password={password} />
        </Suspense>
        <p className="auth-foot">
          A private tool for the staff of <a href="https://leapsandrebounds.com" rel="noopener noreferrer">leapsandrebounds.com</a>. It is not a customer login and never asks for payment details.
          Discord sign-in happens on discord.com, so never type a Discord password here. If you cannot sign in, ask an admin for an account.
        </p>
      </section>
    </main>
  );
}
