import type { OwnPicture } from "../../draft";

/** How the automatic check found the rebounder. Nothing is shown for a picture it did not look at. */
export default function ProductCheck({ picture }: { picture: OwnPicture }) {
  if (picture.score === null) return <span className="badge">Not checked</span>;
  return <>
    <span className={`badge ${picture.passed ? "badge-ok" : "badge-warn"}`} data-tip="An automatic check of the rebounder against its reference photos, out of 100." tabIndex={0}>Product check {Math.round(picture.score)}</span>
    {!picture.passed && <small>{picture.issue ?? "The rebounder may not be exact. Look at it closely."}</small>}
  </>;
}
