import { redirect } from "next/navigation";

/** Social → YouTube opens on its Performance tab. */
export default function YouTubeIndex() {
    redirect("/social/youtube/performance");
}
