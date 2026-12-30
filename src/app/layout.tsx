import type { Metadata } from "next";
import "@/styles/tokens.css";
import "@/styles/ui.css";
import "@/styles/app.css";
import "@/styles/studio.css";
import "@/styles/batches.css";
import "@/styles/library.css";
import "@/styles/videos.css";
import "@/styles/rebounder.css";
import "@/styles/video-editor.css";
import Tooltips from "@/components/Tooltips";

export const metadata: Metadata = {
  title: { default: "Leaps & Rebounds", template: "%s · Leaps & Rebounds" },
  description: "The Leaps & Rebounds content workspace.",
  robots: { index: false, follow: false },
  // Proves to Google that the site is ours, so a wrong safety warning can be reviewed.
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<Tooltips /></body>
    </html>
  );
}
