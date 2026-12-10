"use client";

import VideoTab from "../VideoTab";
import { useStudio } from "../studio";

export default function SocialVideoPage() {
    const { toast } = useStudio();
    return <VideoTab toast={toast} />;
}
