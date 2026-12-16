import { redirect } from "next/navigation";

/**
 * Marketing has no dashboard of its own (removed 2026-12-16: it was not earning
 * its place). The section opens on Ads; the old URL keeps working.
 */
export default function MarketingIndex() {
  redirect("/marketing/ads");
}
