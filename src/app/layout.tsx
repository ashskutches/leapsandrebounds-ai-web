import type { Metadata } from "next";
import "@/styles/tokens.css";
import "@/styles/ui.css";
import "@/styles/app.css";
import "@/styles/studio.css";

export const metadata: Metadata = {
  title: { default: "Leaps & Rebounds", template: "%s · Leaps & Rebounds" },
  description: "The Leaps & Rebounds content workspace.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
