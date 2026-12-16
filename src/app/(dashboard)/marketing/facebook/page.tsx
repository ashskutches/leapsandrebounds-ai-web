import { redirect } from "next/navigation";

/**
 * Facebook is Ad Studio now: the Meta performance dashboard was removed on
 * 2026-12-16. This URL is still where the agency lands after sign-in
 * (lib/access.ts), so it forwards rather than 404s.
 */
export default function FacebookIndex() {
  redirect("/marketing/facebook/studio");
}
