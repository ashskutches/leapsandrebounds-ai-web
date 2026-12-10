"use client";

import CreativeTab from "../CreativeTab";
import { useStudio } from "../studio";

export default function SocialCreativePage() {
    const { me, toast, focusIdea, posts, openPost, goIdeas } = useStudio();
    return (
        <CreativeTab
            me={me} toast={toast} focusIdeaId={focusIdea} posts={posts}
            onOpenPost={openPost} onGoToIdeas={goIdeas}
        />
    );
}
