"use client";
/** Step 5: the approved story becomes one full video, checked against the real product. */
import { AlertCircle, Check, Clapperboard, Loader2, Play } from "lucide-react";
import { money } from "../../decision";
import { colorOf, type VideoDraft } from "../../draft";
import { allReady, going, inTakes, isWhole } from "../../making";
import LastLook from "./LastLook";
import { versionOf } from "../../prompt";
import { takeBack } from "../../_hooks/useDecision";
import { startMaking, stopMaking, useFollowMaking, useMakingWork } from "../../_hooks/useMaking";
import { useOpenVideo } from "../../_hooks/useVideoDraft";
import DownloadButton from "../DownloadButton";
import EndCard from "../previews/EndCard";
import Player from "../previews/Player";
import Shot from "./Shot";
import SoundPanel from "./SoundPanel";

export default function VideoStep({ draft, onDecision }: { draft: VideoDraft; onDecision: () => void }) {
  useFollowMaking();
  const { card, busy, error } = useMakingWork(), { approval } = useOpenVideo();
  const v = versionOf(draft);
  if (!v) return null;
  const make = card?.make, on = going(make), asking = make?.shots.some(s => s.state === "asking"), changed = !!approval && !approval.holds;
  const start = (label: string) => <button type="button" className="btn btn-primary" disabled={busy || !card?.on || !approval?.holds} onClick={() => void startMaking()}>{busy ? <Loader2 size={16} className="spin" /> : <Play size={16} />} {label}</button>;
  const whole = !!make && allReady(make);
  const names = (covers: number[]) => covers.map(n => v.beats[n - 1]?.name ?? "").join(", then ");

  const shots = make && (
    <ol className="mk-list" aria-label="Shots">
      {make.shots.map(s => <Shot key={s.id} shot={s} make={make} name={names(s.covers)} busy={busy} />)}
      <li aria-label="End card"><div className="mk-pic"><EndCard color={colorOf(draft)} words={v.beats.at(-1)!.caption} /></div><div className="mk-name"><strong>End card</strong></div><div className="mk-state"><span><Check size={14} /> No video needed</span></div></li>
    </ol>
  );
  return (
    <div className="mk">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {card && !card.on && !on && make?.status !== "done" && <div className="notice"><AlertCircle size={16} /><span>Making videos is not turned on for this server yet.</span></div>}
      {changed && <div className="notice notice-brand"><AlertCircle size={16} /><span>Something was changed after this video was approved, so nothing new is started. {on ? "Stop it, then approve it again." : "Approve it again to go on."}</span><button type="button" className="btn btn-sm" onClick={onDecision}>Open Previews</button></div>}
      {!card && !error && <div className="skeleton" style={{ height: 260 }} aria-busy="true" />}
      {card && !make && (
        <div className="empty pr-none"><Clapperboard size={26} />
          <p>{busy ? "Starting your video." : `Your full video is made in one go, or in two or three takes when it is longer than 15 seconds. A small draft comes first and is checked, so a problem shows early. It never costs more than ${approval ? money(approval.max_usd) : "the price you approved"}.`}</p>
          {start("Make my video")}
        </div>
      )}
      {make && <>
        {on ? (
          <div className="notice notice-brand" role="status"><Loader2 size={16} className="spin" />
            <span>{make.stopping ? "Stopping. What was already ordered is still finished." : whole ? "Making the sound and joining everything into one file. This takes about a minute." : "Making your video. It takes several minutes and goes on without you, so you can close the page."}</span>
            {!make.stopping && !whole && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void stopMaking()}>Stop</button>}
          </div>
        ) : make.status === "done" ? <div className="notice notice-ok" role="status"><Check size={16} /><span><strong>{make.cut ? "Your video is ready." : "All shots are ready."}</strong> Watch it before you use it: the check looks at still pictures from it, so it can miss a flicker or an unnatural speed.</span></div>
          : <div className="notice" role="status"><AlertCircle size={16} /><span>{make.status === "stopped" ? "Stopped. What is finished stays, and nothing is paid for twice." : make.note}</span>{make.current && !asking && !changed && start("Go on")}</div>}
        {!make.current && !on && !changed && <div className="notice"><AlertCircle size={16} /><span>This was made for an earlier approval. What did not change is used again, and is not paid for again.</span>{start("Make my video")}</div>}
        {whole && (
          <section className="mk-whole" aria-label="Your complete video">
            {/* The file itself, once there is one: what is seen and heard here is what is downloaded. */}
            {make.cut?.url && !on ? (
              <div className="mk-film">
                <video key={make.cut.url} src={make.cut.url} controls playsInline preload="metadata" aria-label="Your complete video" style={{ aspectRatio: draft.choices.shape.replace(":", " / ") }} />
                <div className="pv-side"><h3>Your complete video</h3>
                  <p>{make.cut.seconds} seconds, with your captions, the end card{make.sound?.voice.state === "ready" ? ", the voice" : ""}{make.sound?.music.state === "ready" ? ", the music" : ""}.</p>
                  {make.note && <p>{make.note}</p>}
                  {make.review !== undefined && <LastLook review={make.review} />}
                  {make.cut.download && <p><DownloadButton url={make.cut.download} /></p>}
                </div>
              </div>
            ) : <Player title="Your complete video" beats={v.beats} shots={draft.previews.shots} color={colorOf(draft)} shape={draft.choices.shape} captions={draft.choices.captions}
              clips={make.shots.flatMap(s => (s.kind === "moving" && s.url ? [{ covers: s.covers, url: s.url }] : []))}>
              <p>From start to end, with your captions and the end card. This preview has no sound.</p>
              {on ? <p className="mk-hint">The file with its sound is being made.</p>
                : <><p>{make.note || "It is not in one file yet."}</p>{!changed && make.current && <p><button type="button" className="btn" disabled={busy} onClick={() => void startMaking()}>{busy ? <Loader2 size={16} className="spin" /> : <Clapperboard size={16} />} Join into one file</button></p>}</>}
            </Player>}
            <SoundPanel card={card!} busy={busy} allowed={!!approval?.holds} />
          </section>
        )}
        {/* Once it can be watched whole, that is all there is to see. */}
        {isWhole(make) ? !whole && <ol className="mk-list" aria-label="Your video"><Shot shot={make.shots[0]!} make={make} name="Your full video" busy={busy} /></ol>
          : whole ? <details className="mk-parts"><summary>The separate shots</summary>{shots}</details> : shots}
        {card?.one_take && !inTakes(make) && !on && !changed && (
          <div className="notice"><AlertCircle size={16} /><span>This video was made from separate shots. New ones are made in one go, or in a few longer takes. To make this one again that way, take the approval back and approve the new price. Download this version first if you want to keep it.</span>
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void takeBack().then(onDecision)}>Make it the new way</button></div>
        )}
      </>}
    </div>
  );
}
