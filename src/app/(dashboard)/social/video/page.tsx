import { redirect } from "next/navigation";

/**
 * Video moved to Content → Create → Video (/content/video) on 2026-12-14. This
 * stays so bookmarks and old links land there instead of a 404.
 */
export default function SocialVideoRedirect() {
    redirect("/content/video");
}
