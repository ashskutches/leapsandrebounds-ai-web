"use client";
import { usePathname } from "next/navigation";
import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><title>leapsandrebounds.ai</title></head>
      <body>
        {children}
      </body>
    </html>
  );
}

