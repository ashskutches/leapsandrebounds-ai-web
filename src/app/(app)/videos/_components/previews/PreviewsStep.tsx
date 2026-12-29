"use client";
/** Step 4: is this the right direction? Six images in the order of the video, and the yes or no under them, before any video is paid for. */
import { useState, type CSSProperties, type ReactNode } from "react";
import { AlertCircle, Flag, ImagePlus, Loader2, Maximize2, RefreshCw } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { Photo } from "../../../studio/_components/workspace/bits";
import { PhotoViewer } from "../../../studio/_components/workspace/stage";
import { colorOf, type VideoDraft } from "../../draft";
import { MADE, NUMBERS, notMade, outOfDate, toggleMark, type ShotState } from "../../previews";
import { promptInput, times, versionOf } from "../../prompt";
import { makePreviews, stopPreviews, usePreviewWork } from "../../_hooks/usePreviewWork";
import { changeDraft } from "../../_hooks/useVideoDraft";
import EndCard from "./EndCard";
import Player from "./Player";

const DOING: Partial<Record<ShotState, string>> = { waiting: "Waiting", making: "Being made", checking: "Being checked", again: "Making it once more" };
const list = (ns: number[]) => (ns.length < 2 ? ns.join("") : `${ns.slice(0, -1).join(", ")} and ${ns.at(-1)}`);

export default function PreviewsStep({ draft, people, children }: { draft: VideoDraft; people: Avatar[] | undefined; /** The yes or no, once there is something to decide about. */ children: ReactNode }) {
  const { job, error } = usePreviewWork();
  const [zoom, setZoom] = useState<string | null>(null);
  const v = versionOf(draft), p = draft.previews;
  if (!v) return null;
  const input = people ? promptInput(draft, colorOf(draft), people) : null;
  const running = !!p.job, none = notMade(draft), old = input && !running ? outOfDate(draft, input) : [];
  const doing = (n: number) => (running ? job?.shots.find(s => s.n === n && s.state !== "ready") ?? (p.job!.keys[n] && !job ? { state: "waiting" as const, note: "" } : undefined) : job?.shots.find(s => s.n === n && s.state === "failed"));
  const make = (only: readonly number[]) => { if (people) void makePreviews(only, people); };
  const at = times(v.beats), color = colorOf(draft), { shape } = draft.choices, asked = Object.keys(p.job?.keys ?? {}).length;
  const finished = running && job ? job.shots.filter(s => p.job!.keys[s.n] && (s.state === "ready" || s.state === "failed" || s.state === "checking")).length : 0;
  const shown = none.length < MADE || running;

  return (
    <div className="pv">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {!shown && (
        <div className="empty pr-none">
          <p>Five images are made from your script, with the same person and room in each. The sixth is your end card.</p>
          <button type="button" className="btn btn-primary" onClick={() => make(NUMBERS)} disabled={!people}><ImagePlus size={16} /> Make my previews</button>
        </div>
      )}
      {running && (
        <div className="notice notice-brand" role="status">
          <Loader2 size={16} className="spin" />
          <span>{job?.status === "stopped" ? "Stopping. A picture that was already ordered is still finished." : `Making your previews: ${finished} of ${asked} made. The first one sets the person and the room, so it comes alone. This takes a few minutes, and you can close the page.`}</span>
          {job?.status !== "stopped" && <button type="button" className="btn btn-sm" onClick={() => void stopPreviews()}>Stop</button>}
        </div>
      )}
      {!running && shown && (none.length > 0 || old.length > 0) && (
        <div className="notice notice-brand">
          <AlertCircle size={16} />
          <span>{old.length > 0 && `You changed the script or your choices, so ${old.length === 1 ? `image ${old[0]} no longer matches` : `images ${list(old)} no longer match`}. `}{none.length > 0 && `${none.length === 1 ? `Image ${none[0]} is` : `Images ${list(none)} are`} missing. `}The others stay as they are.</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => make([...none, ...old].sort((a, b) => a - b))} disabled={!people}><RefreshCw size={15} /> Make {none.length + old.length === 1 ? "it" : "them"} {none.length && !old.length ? "now" : "again"}</button>
        </div>
      )}
      {shown && <>
        <div className="pv-head">
          <h3>Is this the right direction?</h3>
          <p>The video is filmed from image 1, and the others show where the story goes. Press an image to mark it if something is wrong with it.</p>
        </div>
        <ol className="pv-six" data-tall={shape === "9:16" || undefined} style={{ "--shape": shape.replace(":", " / ") } as CSSProperties}>
          {v.beats.map((b, i) => {
            const n = i + 1, end = n > MADE, shot = p.shots[i], busy = end ? undefined : doing(n), marked = p.marks.includes(n), has = end || !!shot;
            return (
              <li key={n} className={marked ? "is-marked" : ""} aria-label={`Image ${n}, ${b.name}`}>
                <div className="pv-pic">
                  {has ? <>
                    <div className="pv-img">{end ? <EndCard color={color} words={b.caption} /> : <Photo src={shot!.url} alt={b.shows} width={640} />}</div>
                    <button type="button" className="pv-mark" aria-pressed={marked} aria-label={`Something is wrong with image ${n}`} onClick={() => changeDraft(d => toggleMark(d, n))} />
                  </> : <div className={busy && busy.state !== "failed" ? "skeleton" : "pv-none"} />}
                  {marked && <span className="pv-flag"><Flag size={13} /> Marked</span>}
                  {!marked && !busy && p.fresh.includes(n) && <span className="pv-flag is-new">New</span>}
                  {busy && DOING[busy.state] && <span className="pv-doing"><Loader2 size={13} className={busy.state === "waiting" ? "" : "spin"} /> {DOING[busy.state]}</span>}
                  {shot && !end && <button type="button" className="icon-btn pv-zoom" onClick={() => setZoom(shot.url)} aria-label={`See image ${n} full size`}><Maximize2 size={15} /></button>}
                </div>
                <strong>{n}. {b.name}</strong>
                <span>{b.caption || "No words on screen"}</span>
                <small>{at[i]!.from} to {at[i]!.to} s</small>
                {!end && shot && !busy && (shot.ok === false ? <p className="pv-note"><AlertCircle size={13} /> {shot.note || "Look at this one closely."}</p> : shot.ok === null ? <p className="pv-note is-open">Not reviewed. Look at it closely.</p> : null)}
                {busy?.state === "failed" && <p className="pv-note"><AlertCircle size={13} /> {busy.note || "This picture could not be made."}</p>}
                {!end && !running && shot?.ok === false && !old.includes(n) && <button type="button" className="link" onClick={() => make([n])} disabled={!people}><RefreshCw size={13} /> Make it again</button>}
              </li>
            );
          })}
        </ol>
        {!running && p.together.ok === false && <div className="notice"><AlertCircle size={16} /><span><strong>All together:</strong> {p.together.note}</span></div>}
        <div className="pv-below">
          {!running && !none.length && !old.length && children}
          {none.length < MADE && <Player beats={v.beats} shots={p.shots} color={color} shape={shape} captions={draft.choices.captions} />}
        </div>
      </>}
      {zoom && <PhotoViewer url={zoom} alt="Preview" onClose={() => setZoom(null)} />}
    </div>
  );
}
