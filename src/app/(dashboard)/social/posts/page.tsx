"use client";

import PostsTab from "../PostsTab";
import { useStudio } from "../studio";

export default function SocialPostsPage() {
    const { posts, selectedPost, setSelectedPost, me, toast, goIdeas } = useStudio();
    return (
        <PostsTab
            state={posts} selectedId={selectedPost} onSelect={setSelectedPost}
            me={me} toast={toast} onGoToIdeas={goIdeas}
        />
    );
}
