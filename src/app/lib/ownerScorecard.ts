/**
 * Presentation rules for the Command Center's "At a glance" scorecard.
 *
 * The scoring itself happens on the bot (leapsandrebounds-ai-api utils/command-scorecard.ts);
 * this file only decides how a scored metric looks, so the colour a tile shows and
 * the words beside it cannot drift apart.
 *
 * The four colours are the owner's own spec: green up, white steady, orange down,
 * red critical. Grey is "not tracked" — a hole in the data, never a bad result.
 */

export type Status = "up" | "steady" | "down" | "critical" | "untracked";
export type Unit = "usd" | "pct" | "ratio" | "count" | "days";

export interface ScoredMetric {
  key: string;
  label: string;
  unit: Unit;
  direction: "higher" | "lower";
  value: number | null;
  baseline: number | null;
  changePct: number | null;
  benchmark?: { value: number; measure: "value" | "roas"; label: string; source: string };
  benchmarkValue?: number | null;
  benchmarkRatio: number | null;
  historyScore: number | null;
  benchmarkScore: number | null;
  score: number | null;
  status: Status;
  detail?: string[];
  untrackedReason?: string;
  approx?: boolean;
  /** Traffic only: % of all site sessions and purchase revenue, now and in the baseline. */
  share?: { sessions: number; revenue: number; baselineSessions: number | null; baselineRevenue: number | null };
  space: string;
  section: string;
}

export interface ScoredSection {
  id: string;
  label: string;
  space: string;
  score: number | null;
  status: Status;
  metrics: ScoredMetric[];
}

export interface Scorecard {
  overall: number | null;
  overallStatus: Status;
  sections: ScoredSection[];
  window: { days: number; baseline: "yoy" | "prior"; baselineDays: number; start: string; end: string };
  degraded: { feed: string; error: string }[];
  generatedAt: string;
  cached?: boolean;
}

export const STATUS_COLOR: Record<Status, string> = {
  up: "#22c55e",
  steady: "#f0ede8",
  down: "#f97316",
  critical: "#f43f5e",
  untracked: "#6b7280",
};

export const STATUS_LABEL: Record<Status, string> = {
  up: "Up",
  steady: "Steady",
  down: "Down",
  critical: "Critical",
  untracked: "Not tracked",
};

/** Traffic channels are scored on attributed revenue per day. */
const PER_DAY_SECTIONS = new Set(["traffic"]);

export function formatValue(m: Pick<ScoredMetric, "value" | "unit" | "section" | "key">): string {
  const v = m.value;
  if (v == null) return "—";
  switch (m.unit) {
    case "usd": {
      const s = v >= 1000 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(v >= 100 ? 0 : 2)}`;
      return PER_DAY_SECTIONS.has(m.section) ? `${s}/day` : s;
    }
    case "pct": return `${v.toFixed(v >= 10 ? 1 : 2)}%`;
    case "ratio": return `${v.toFixed(2)}×`;
    case "days": return `${Math.round(v)}d`;
    case "count": return m.key === "warranty" ? `${Math.round(v)}/mo` : Math.round(v).toLocaleString("en-US");
  }
}

/**
 * The change line, coloured by whether it is GOOD, not by its sign: a bounce rate
 * falling 6% is a green arrow pointing down.
 */
export function changeTone(m: Pick<ScoredMetric, "changePct" | "direction">): "good" | "bad" | "flat" | null {
  if (m.changePct == null) return null;
  if (Math.abs(m.changePct) < 2) return "flat";
  const better = m.direction === "higher" ? m.changePct > 0 : m.changePct < 0;
  return better ? "good" : "bad";
}

export function formatChange(changePct: number | null): string {
  if (changePct == null) return "";
  const sign = changePct > 0 ? "+" : "";
  return `${sign}${changePct.toFixed(Math.abs(changePct) >= 10 ? 0 : 1)}%`;
}

export function baselineLabel(w: Scorecard["window"]): string {
  return w.baseline === "yoy" ? "vs same period last year" : `vs prior ${w.baselineDays} days`;
}

/**
 * What the Analyse button tells the agent: the tiles that are not fine, worst
 * first, with the numbers on them. Steers the run; the agent still reads the
 * live data itself.
 */
export function analysisFocus(section: ScoredSection, w: Scorecard["window"]): string {
  const rank: Record<Status, number> = { critical: 0, down: 1, steady: 2, up: 3, untracked: 4 };
  const flagged = section.metrics
    .filter(m => m.status === "critical" || m.status === "down")
    .sort((a, b) => rank[a.status] - rank[b.status]);
  const lines = (flagged.length ? flagged : section.metrics.filter(m => m.status !== "untracked"))
    .map(m => `${m.label} ${formatValue(m)} (${STATUS_LABEL[m.status].toLowerCase()}${m.changePct != null ? `, ${formatChange(m.changePct)} ${baselineLabel(w)}` : ""}${m.benchmark ? `, benchmark ${m.benchmark.label}` : ""})`);
  return `Command Center scorecard, ${section.label}, last ${w.days} days: ${lines.join("; ")}.`;
}

/** "26% of visits · 25% of sales", so a $/day figure reads against the whole site. */
export function formatShare(share: ScoredMetric["share"]): string | null {
  if (!share) return null;
  const pct = (n: number) => n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`;
  return `${pct(share.sessions)} of visits · ${pct(share.revenue)} of sales`;
}

/** The expanded line: this period's share against the baseline's, in points. */
export function formatShareHistory(share: ScoredMetric["share"], baselineName: string): string | null {
  if (!share || share.baselineSessions == null || share.baselineRevenue == null) return null;
  const pct = (n: number) => `${n.toFixed(1)}%`;
  return `Share of visits ${pct(share.sessions)} (${baselineName} ${pct(share.baselineSessions)}) · `
    + `share of sales ${pct(share.revenue)} (${baselineName} ${pct(share.baselineRevenue)})`;
}
