import { AlertCircle } from "lucide-react";
import { findings, type WholeReview } from "../../making";

/** What the last look at the finished video found. It decides nothing. When all is well there is nothing to say, and when nobody looked it says so. */
export default function LastLook({ review }: { review: WholeReview | null }) {
  if (!review) return <p>The final check did not run. Watch it closely before you use it.</p>;
  if (review.ok) return null;
  const found = findings(review);
  return (
    <div className="pr-checks" role="group" aria-label="Final check">
      {found.length ? found.map(f => <p key={f.name}><AlertCircle size={14} /> <strong>{f.name}{f.at === null ? "" : `, at ${f.at.toFixed(1)} seconds`}:</strong> {f.note}</p>) : <p><AlertCircle size={14} /> Watch it closely before you use it.</p>}
    </div>
  );
}
