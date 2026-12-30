"use client";
/** The team's scenarios, and changing them. The answer of the server is what is shown. */
import { useState } from "react";
import { TTL, invalidate, patch, post, useCached } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import type { OwnPicture } from "../draft";
import { SCENARIOS, scenarioTiles, shortName, type TeamScenario } from "../scenarios";

/** Into the team's list. The same picture twice is still one. */
export const saveScenario = (own: OwnPicture) => post<{ scenario: TeamScenario }>(SCENARIOS, { id: newId(), title: shortName(own.idea), own });

export function useScenarios(made: readonly OwnPicture[]) {
  const { data } = useCached<{ scenarios: TeamScenario[] }>(SCENARIOS, TTL.list);
  const [changed, setChanged] = useState<TeamScenario[]>([]);
  const team = [...changed.filter(c => !data?.scenarios.some(s => s.id === c.id)), ...(data?.scenarios ?? []).map(s => changed.find(c => c.id === s.id) ?? s)];
  const keep = ({ scenario }: { scenario: TeamScenario }) => { invalidate(SCENARIOS); setChanged(x => [scenario, ...x.filter(y => y.id !== scenario.id)]); };
  return {
    ...scenarioTiles(team, made),
    change: async (id: string, to: { title?: string; favorite?: boolean; hidden?: boolean }) => {
      // One of this video's pictures that is not in the list on this page yet. If the server has it, it answers with that one.
      const own = team.some(t => t.id === id) ? undefined : made.find(p => p.url === id);
      let at = id;
      if (own) { const saved = await saveScenario(own); keep(saved); at = saved.scenario.id; }
      keep(await patch(`${SCENARIOS}/${at}`, to));
    },
  };
}
export type Scenarios = ReturnType<typeof useScenarios>;
