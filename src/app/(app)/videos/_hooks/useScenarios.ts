"use client";
/** The team's scenarios, and changing them. The answer of the server is what is shown. */
import { useState } from "react";
import { TTL, invalidate, patch, post, useCached } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import type { OwnPicture } from "../draft";
import { SCENARIOS, scenarioTiles, type TeamScenario } from "../scenarios";

export function useScenarios() {
  const { data } = useCached<{ scenarios: TeamScenario[] }>(SCENARIOS, TTL.list);
  const [changed, setChanged] = useState<TeamScenario[]>([]);
  const team = [...changed.filter(c => !data?.scenarios.some(s => s.id === c.id)), ...(data?.scenarios ?? []).map(s => changed.find(c => c.id === s.id) ?? s)];
  const keep = ({ scenario }: { scenario: TeamScenario }) => { invalidate(SCENARIOS); setChanged(x => [scenario, ...x.filter(y => y.id !== scenario.id)]); };
  return {
    ...scenarioTiles(team),
    change: async (id: string, to: { title?: string; favorite?: boolean; hidden?: boolean }) => keep(await patch(`${SCENARIOS}/${id}`, to)),
    add: async (title: string, own: OwnPicture) => keep(await post(SCENARIOS, { id: newId(), title, own })),
  };
}
export type Scenarios = ReturnType<typeof useScenarios>;
