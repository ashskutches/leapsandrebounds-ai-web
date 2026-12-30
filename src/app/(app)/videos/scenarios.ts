/**
 * The scenarios as the team sees them: the ready-made ones with the team's own names,
 * favourites first, then the ones people saved. No network and no React.
 */
import { SCENES, scenePicture, type OwnPicture, type VideoDraft } from "./draft.ts";

export const SCENARIOS = "/admin/studio/videos/scenarios", NAME_MAX = 40;
/** What the server keeps about one. A ready-made one is only there once something about it was changed. */
export interface TeamScenario { id: string; title: string | null; favorite: boolean; hidden: boolean; own?: OwnPicture }
export interface ScenarioTile { id: string; title: string; hint: string; picture: string; favorite: boolean; own?: OwnPicture }

/** Favourites first, and otherwise in the order they had. */
export const favoritesFirst = <T extends { favorite?: boolean }>(list: readonly T[]): T[] => [...list.filter(x => x.favorite), ...list.filter(x => !x.favorite)];

/** `made` are the pictures of this video. One the team's list does not have yet is shown from here, under its address, so nothing paid for is out of sight. */
export function scenarioTiles(team: readonly TeamScenario[], made: readonly OwnPicture[] = []): { shown: ScenarioTile[]; removed: ScenarioTile[] } {
  const ready = SCENES.map(s => ({ id: s.id, title: s.title, hint: s.hint, picture: scenePicture(s.id) }));
  const saved = team.filter(t => t.own).map(t => ({ id: t.id, title: t.title ?? "Saved scenario", hint: t.own!.idea, picture: t.own!.url, own: t.own! }));
  const fresh = made.filter(p => !saved.some(t => t.own.url === p.url)).map(p => ({ id: p.url, title: shortName(p.idea), hint: p.idea, picture: p.url, own: p }));
  const all = [...fresh, ...saved, ...ready].map(x => { const t = team.find(y => y.id === x.id); return { ...x, title: t?.title || x.title, favorite: !!t?.favorite, hidden: !!t?.hidden }; });
  return { shown: favoritesFirst(all.filter(x => !x.hidden)), removed: all.filter(x => x.hidden) };
}
export const isChosen = (d: VideoDraft, t: ScenarioTile) => (t.own ? d.start === "own" && d.ownUrl === t.own.url && d.own.trim() === t.own.idea : d.start === "scene" && d.scene === t.id);
/** A first name for a scenario somebody wrote: its first few words. */
export function shortName(idea: string): string {
  const words = idea.trim().split(/\s+/);
  let out = "";
  for (const w of words) { if (`${out} ${w}`.trim().length > 32) break; out = `${out} ${w}`.trim(); }
  return (out || idea.trim().slice(0, 32)).replace(/[.,;:]+$/, "");
}
