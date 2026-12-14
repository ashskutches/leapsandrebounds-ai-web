import { redirect } from "next/navigation";

/** /social opens on the Dashboard, which has its own URL (/social/dashboard). */
export default function SocialIndex() {
    redirect("/social/dashboard");
}
