"use client";

import IdeasTab from "../IdeasTab";
import { useStudio } from "../studio";

export default function SocialIdeasPage() {
    const { research, me, toast, ideasVersion, openPost, openCreative } = useStudio();
    return (
        <IdeasTab
            research={research} me={me} toast={toast} refreshKey={ideasVersion}
            onOpenPost={openPost} onOpenCreative={openCreative}
        />
    );
}
