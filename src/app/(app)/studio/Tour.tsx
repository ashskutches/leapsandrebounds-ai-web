"use client";
/**
 * A short guided tour of Image Studio: one feature at a time, each pointed at
 * on the page. It opens by itself the first time the named reviewer signs in,
 * and again from the "Tour" button. `?tour=1` opens it for anyone, for testing.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { TTL, useCachedUrl } from "@/app/lib/api";

export interface TourStep { target: string; title: string; body: string; points?: string[]; /** Shown only when the page has this. */ only?: "words" | "research" }

export const STUDIO_TOUR: TourStep[] = [
  { target: ".ws", title: "Welcome to Image Studio", body: "This is where a product photo or a finished social post is made in about a minute. The choices are on the left, the result appears on the right. Everything has a sensible default, so you can press Generate straight away." },
  { target: "[data-tour='idea']", title: "1. Say what you want (optional)", body: "One line is enough, for example: a quick bounce before the school run. Leave it empty and a scene is written for you. On an empty page you can also start from one of the ideas on the right." },
  { target: "[data-tour='format']", title: "2. Format", body: "Each row shows what is chosen now. Click one to change it, then use the arrow to come back.", points: ["Social post, story, ad, banner and more: each sets the right shape", "With post copy adds a headline, a button and a caption. Image only is just the photograph"] },
  { target: "[data-tour='rebounder']", title: "3. Rebounder", body: "This is where accuracy comes from. The image model copies real studio photos of the product you pick here.", points: ["The rebounder is locked to those photos: six black legs, black frame, wordmark", "Bungee colour: grey, green, red, orange, blue, pink or purple"] },
  { target: "[data-tour='person']", title: "4. Person and scene", body: "Choose who is in the picture and where it is.", points: ["A saved person keeps the same face", "Or choose a dog, a cat or anything else", "Scene sets the room, the light and the colours"] },
  { target: "[data-tour='words']", only: "words", title: "5. Words on the image", body: "Choose where the headline sits. The AI suggests headlines, supporting lines and buttons to pick from, written in the brand voice, or type your own. The text is laid over the photo, so it is always sharp and spelled correctly." },
  { target: "[data-tour='more']", title: "6. The prompt, if you want it", body: "Under More options. The scene is written for you from your choices. You can read it, edit it or have it reworded. The part that locks the rebounder cannot be changed from here." },
  { target: ".ws-go", title: "7. Generate", body: "Makes the image with GPT Image 2, and the post copy with Claude. It takes about a minute. You can ask for up to three versions and keep the one you like." },
  { target: ".ws-stage", title: "8. The result", body: "Your image appears here with the words already placed.", points: ["Product check: how closely the rebounder matches the real photos, with what it found", "Full screen view, with the size and aspect ratio", "Edit text: move, resize or reword the headline and button", "Download the image, or Finish to review everything"] },
  { target: ".ws-stage", title: "9. Confidence score", body: "After each image the AI scores the post out of 100: how likely it is to earn attention, judged on the hook, clarity, visual quality, platform fit and more.", points: ["It lists specific ways to raise the score", "Apply one, or Apply all in a single click", "The post is rewritten or the image remade, then scored again"] },
  { target: ".ws-stage", title: "10. Change the picture", body: "Describe an edit in plain words, such as: make it a sunny morning. The image is updated and the rebounder is kept as it is. The Post copy tab holds the title, description, keywords and hashtags, ready to copy." },
  { target: ".ic-head-actions", title: "11. Name, drafts and new", body: "Every piece of work gets a name automatically. Save a draft to come back to it, open earlier drafts, or press New to start again." },
  { target: ".side-link[href='/campaigns']", title: "Campaigns: in progress", body: "Campaigns will plan a set of posts from one brief, make them in the background with AI agents, score each one, and hold them for your approval before anything is posted. It is still being built, so treat that page as a preview for now." },
];

/** The same walk for a batch: work is saved for the team, and images are made in the background. */
const RESEARCH_STEP: TourStep = { target: "[data-tour='more']", only: "research", title: "6. Competitor research (optional)", body: "Under More options. See what bellicon, JumpSport and BCAN are posting and advertising, pick up to five posts you like, and get three directions for this batch. Apply one and it shapes the picture and the words.", points: ["Nothing of theirs is copied: only the idea is used", "Your own choices are kept unless you say otherwise", "One run is shared by the whole team for a day"] };

export const BATCH_TOUR: TourStep[] = STUDIO_TOUR.flatMap(step => (step.target === "[data-tour='more']" ? [RESEARCH_STEP, step] : [step])).map((step, i) => {
  // Numbered by where it stands, so an added step does not throw the rest out.
  const title = step.title.replace(/^\d+\./, `${i}.`);
  if (step.target === ".ws") return { ...step, title, body: "This is one batch: everything you try for one post or picture, kept together and saved for the team. The choices are on the left, the results on the right. Everything has a sensible default, so you can press Generate straight away." };
  if (step.target === ".ws-go") return { ...step, title, body: "Makes up to three images at a time, and writes the post copy. It usually takes a couple of minutes and runs in the background, so you can keep working, open another batch or close the page.", points: ["Generate again adds a new round; earlier images stay", "Changes you make meanwhile are for the next images"] };
  if (step.target === ".ic-head-actions") return { ...step, title: `${i}. Saved as you go`, body: "Every change is saved by itself about a second after you stop typing, and a name is chosen for you. Batches, at the top left, lists everything the team has made." };
  return { ...step, title };
});

/** Who the guided tour opens for by itself on a first visit, by sign-in ID. Everyone has the Tour guide button. */
const TOUR_FOR = ["local:ash"];
const TOUR_SEEN = "lr-studio-tour-seen-v1";

/** Whether the tour is showing: from its button, from `?tour=1`, or by itself on that first visit. */
export function useTour() {
  const { data: me } = useCachedUrl<{ user: { id?: string } | null }>("/api/auth/me", TTL.list);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get("tour") === "1";
    const first = TOUR_FOR.includes(me?.user?.id ?? "") && !localStorage.getItem(TOUR_SEEN);
    if (!forced && !first) return;
    // After the page has drawn, so the first step has something to point at.
    const t = setTimeout(() => setOpen(true), 500);
    return () => clearTimeout(t);
  }, [me]);
  const close = useCallback(() => { setOpen(false); try { localStorage.setItem(TOUR_SEEN, "1"); } catch { /* storage blocked */ } }, []);
  return { open, start: () => setOpen(true), close };
}

const PAD = 8, GAP = 14, CARD_W = 360;

export default function Tour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const step = steps[i]!;
  const card = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => {
    const el = document.querySelector<HTMLElement>(step.target);
    if (!el) { setBox(null); return; }
    const r = el.getBoundingClientRect();
    // A very tall target is shown by its top part, so the card always has somewhere to sit.
    setBox({ x: r.left - PAD, y: Math.max(8, r.top - PAD), w: r.width + PAD * 2, h: Math.min(r.height + PAD * 2, window.innerHeight * 0.62) });
  }, [step.target]);

  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(step.target);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const t = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(t);
  }, [step.target, measure]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI(n => Math.min(steps.length - 1, n + 1));
      if (e.key === "ArrowLeft") setI(n => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [measure, onClose, steps.length]);

  // Beside the target when there is room, otherwise under it, otherwise centred. Always inside the window.
  const vw = typeof window === "undefined" ? 1280 : window.innerWidth, vh = typeof window === "undefined" ? 800 : window.innerHeight;
  let left = (vw - CARD_W) / 2, top = vh * 0.3;
  if (box) {
    if (box.x + box.w + GAP + CARD_W < vw - 8) { left = box.x + box.w + GAP; top = box.y; }
    else if (box.x - GAP - CARD_W > 8) { left = box.x - GAP - CARD_W; top = box.y; }
    else { left = Math.min(vw - CARD_W - 8, Math.max(8, box.x)); top = box.y + box.h + GAP; }
  }
  // The card's own height is only known once it is drawn, so its final place is set then: never past the bottom edge.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    el.style.left = `${left}px`;
    el.style.top = `${Math.max(8, Math.min(top, window.innerHeight - el.offsetHeight - 8))}px`;
  });
  const last = i === steps.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Image Studio tour">
      {box
        ? <div className="tour-spot" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />
        : <div className="tour-dim" />}
      <div ref={card} className="tour-card" style={{ width: CARD_W }}>
        <button type="button" className="icon-btn tour-x" onClick={onClose} aria-label="Close the tour"><X size={16} /></button>
        <small>Step {i + 1} of {steps.length}</small>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        {step.points && <ul>{step.points.map(p => <li key={p}>{p}</li>)}</ul>}
        <div className="tour-bar"><i style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
        <footer>
          <button type="button" className="link" onClick={onClose}>Skip tour</button>
          <span className="grow" />
          {i > 0 && <button type="button" className="btn btn-sm" onClick={() => setI(i - 1)}><ArrowLeft size={15} /> Back</button>}
          <button type="button" className="btn btn-sm btn-primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? "Done" : <>Next <ArrowRight size={15} /></>}</button>
        </footer>
      </div>
    </div>
  );
}
