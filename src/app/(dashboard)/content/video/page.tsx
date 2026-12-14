import { redirect } from "next/navigation";

/**
 * Video lived here briefly on 2026-12-14 before it became Social → YouTube.
 * Its making half is YouTube → Create; this stays so old links land there.
 */
export default function ContentVideoRedirect() {
    redirect("/social/youtube/create");
}
