"use client";
/** Step 5: the approved story becomes one full video, checked against the real product. */
import { AlertCircle, Clapperboard, Loader2, Play } from "lucide-react";
import { colorOf, type VideoDraft } from "../../draft";
import { allReady, going, inTakes, isWhole, soundTrouble } from "../../making";
import LastLook from "./LastLook";
import { versionOf } from "../../prompt";
import { takeBack } from "../../_hooks/useDecision";
import { startMaking, stopMaking, useFollowMaking, useMakingWork } from "../../_hooks/useMaking";
import { useOpenVideo } from "../../_hooks/useVideoDraft";
import DownloadButton from "../DownloadButton";
import EndCard from "../previews/EndCard";
import Player from "../previews/Player";
import Shot from "./Shot";

export default function VideoStep({ draft, onDecision }: { draft: VideoDraft; onDecision: () => void }) {
  useFollowMaking();
  const { card, busy, error } = useMakingWork(), { approval } = useOpenVideo();
  const v = versionOf(draft);
  if (!v) return null;
  const make = card?.make, on = going(make), asking = make?.shots.some(s => s.state === "asking"), changed = !!approval && !approval.holds;
  const start = (label: string) => <button type="button" className="btn btn-primary" disabled={busy || !card?.on || !approval?.holds} onClick={() => void startMaking()}>{busy ? <Loader2 size={16} className="spin" /> : <Play size={16} />} {label}</button>;
  const whole = !!make && allReady(make), trouble = soundTrouble(make);
  const names = (covers: number[]) => covers.map(n => v.beats[n - 1]?.name ?? "").join(", then ");

  const shots = make && (
    <ol className="mk-list" aria-label="Shots">
      {make.shots.map(s => <Shot key={s.id} shot={s} make={make} name={names(s.covers)} busy={busy} />)}
      <li aria-label="End card"><div className="mk-pic"><EndCard color={colorOf(draft)} words={v.beats.at(-1)!.caption} /></div><div className="mk-name"><strong>End card</strong></div></li>
    </ol>
  );
  return (
    <div className="mk">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {card && !card.on && !on && make?.status !== "done" && <div className="notice"><AlertCircle size={16} /><span>Making videos is not turned on for this server yet.</span></div>}
      {changed && <div className="notice notice-brand"><AlertCircle size={16} /><span>Something was changed after this video was approved. {on ? "Stop it, then approve it again." : "Approve it again to go on."}</span><button type="button" className="btn btn-sm" onClick={onDecision}>Open Previews</button></div>}
      {!card && !error && <div className="skeleton" style={{ height: 260 }} aria-busy="true" />}
      {card && !make && (
        <div className="empty pr-none"><Clapperboard size={26} />
          <p>{busy ? "Starting your video." : "Your video is approved and can be made."}</p>
          {start("Make my video")}
        </div>
      )}
      {make && <>
        {on ? (
          <div className="notice notice-brand" role="status"><Loader2 size={16} className="spin" />
            <span>{make.stopping ? "Stopping. What was already ordered is still finished." : whole ? "Making the sound and joining everything into one file. This takes about a minute." : "Making your video. This takes several minutes, and you can close the page."}</span>
            {!make.stopping && !whole && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void stopMaking()}>Stop</button>}
          </div>
        ) : make.status !== "done" && !asking && <div className="notice" role="status"><AlertCircle size={16} /><span>{make.status === "stopped" ? "Stopped." : make.note}</span>{make.current && !changed && start("Go on")}</div>}
        {!make.current && !on && !changed && <div className="notice"><AlertCircle size={16} /><span>This was made for an earlier approval.</span>{start("Make my video")}</div>}
        {trouble.length > 0 && (
          <div className="notice"><AlertCircle size={16} /><span>{trouble.map(t => t.line).join(" ")}</span>
            {make.current && !changed && trouble.some(t => t.again) && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void startMaking()}>{busy && <Loader2 size={15} className="spin" />} Try the sound again</button>}</div>
        )}
        {whole && (
          <section className="mk-whole" aria-label="Your complete video">
            {/* The file itself, once there is one: what is seen and heard here is what is downloaded. */}
            {make.cut?.url && !on ? (
              <div className="mk-film">
                <video key={make.cut.url} src={make.cut.url} controls playsInline preload="metadata" aria-label="Your complete video" style={{ aspectRatio: draft.choices.shape.replace(":", " / ") }} />
                <div className="pv-side">
                  {make.note && <p>{make.note}</p>}
                  {make.review !== undefined && <LastLook review={make.review} />}
                  {make.cut.download && <p><DownloadButton url={make.cut.download} /></p>}
                </div>
              </div>
            ) : <Player title="Your complete video" beats={v.beats} shots={draft.previews.shots} color={colorOf(draft)} shape={draft.choices.shape} captions={draft.choices.captions}
              clips={make.shots.flatMap(s => (s.kind === "moving" && s.url ? [{ covers: s.covers, url: s.url }] : []))}>
              {on ? <p className="mk-hint">The file with its sound is being made.</p>
                : <><p>{make.note || "It is not in one file yet."}</p>{!changed && make.current && <p><button type="button" className="btn" disabled={busy} onClick={() => void startMaking()}>{busy ? <Loader2 size={16} className="spin" /> : <Clapperboard size={16} />} Join into one file</button></p>}</>}
            </Player>}
          </section>
        )}
        {/* Once it can be watched whole, that is all there is to see. */}
        {isWhole(make) ? !whole && <ol className="mk-list" aria-label="Your video"><Shot shot={make.shots[0]!} make={make} name="Your full video" busy={busy} /></ol>
          : whole ? <details className="mk-parts"><summary>The separate shots</summary>{shots}</details> : shots}
        {card?.one_take && !inTakes(make) && !on && !changed && (
          <div className="notice"><AlertCircle size={16} /><span>This video was made from separate shots. New ones are made in one go. Download this one first if you want to keep it.</span>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void takeBack().then(onDecision)}>Make it the new way</button></div>
        )}
      </>}
    </div>
  );
}
