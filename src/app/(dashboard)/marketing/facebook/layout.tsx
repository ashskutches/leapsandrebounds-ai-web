"use client";
import React from "react";
import { usePathname } from "next/navigation";
import { BarChart3, Wand2 } from "lucide-react";
import SectionTabs, { type SectionTab } from "@/components/SectionTabs";
import { FB_BLUE } from "./shared";

/**
 * Marketing → Facebook. Two tabs: how the ads are doing, and the studio that
 * makes new image ads. This is the whole of what the agency tier can open.
 */
const NAV: SectionTab[] = [
  { href: "/marketing/facebook",        label: "Dashboard", icon: BarChart3, exact: true },
  { href: "/marketing/facebook/studio", label: "Ad Studio", icon: Wand2 },
];

export default function FacebookLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div>
      <SectionTabs items={NAV} pathname={pathname} idPrefix="facebook" color={FB_BLUE} />
      {children}
    </div>
  );
}
