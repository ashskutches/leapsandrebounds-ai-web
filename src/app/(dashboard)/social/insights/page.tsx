"use client";

/** Social → Insights. The same board every space renders; see components/InsightsBoard. */
import InsightsBoard from "@/components/InsightsBoard";

export default function SocialInsightsPage() {
    return (
        <InsightsBoard
            section="social"
            emptyHint={<>Nothing open for Social in this lane. The Social lead agent files here when it runs.</>}
        />
    );
}
