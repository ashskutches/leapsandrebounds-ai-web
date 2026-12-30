import { AlertCircle, Check, CircleDashed } from "lucide-react";
import { findings, type WholeReview } from "../../making";

/** The last look at the finished video: opening, story, pace, captions and ending. It decides nothing, and says so when nobody looked. */
export default function LastLook({ review }: { review: WholeReview | null }) {
  if (!review) return <p className="badge"><CircleDashed size={13} /> Final check: not reviewed</p>;
  const found = findings(review);
  return (
    <div className="pr-checks" role="group" aria-label="Final check">
      <p className={`badge ${review.ok ? "badge-ok" : "badge-warn"}`}>{review.ok ? <Check size={13} /> : <AlertCircle size={13} />} Final check: {review.score} of 100{review.ok ? "" : ", worth a look"}</p>
      {found.map(f => <p key={f.name}><strong>{f.name}{f.at === null ? "" : `, at ${f.at.toFixed(1)} seconds`}:</strong> {f.note}</p>)}
    </div>
  );
}
