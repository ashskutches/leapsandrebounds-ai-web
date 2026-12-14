import { redirect } from "next/navigation";

/** The Video tab became Social → YouTube on 2026-12-14. Old links land on its Create tab. */
export default function SocialVideoRedirect() {
    redirect("/social/youtube/create");
}
