import { test } from "node:test";
import assert from "node:assert/strict";

import { analysisFocus, changeTone, formatChange, formatShare, formatShareHistory, formatValue, type ScoredSection } from "./ownerScorecard.ts";

test("traffic money reads per day; website money does not", () => {
  assert.equal(formatValue({ value: 686.44, unit: "usd", section: "traffic", key: "google_ads" }), "$686/day");
  assert.equal(formatValue({ value: 312.5, unit: "usd", section: "website", key: "aov" }), "$313");
  assert.equal(formatValue({ value: null, unit: "pct", section: "website", key: "bounce_rate" }), "—");
  assert.equal(formatValue({ value: 84, unit: "count", section: "post_sale", key: "warranty" }), "84/mo");
});

test("change colour follows what is good, not the sign", () => {
  assert.equal(changeTone({ changePct: -6, direction: "lower" }), "good");  // bounce falling
  assert.equal(changeTone({ changePct: -6, direction: "higher" }), "bad");
  assert.equal(changeTone({ changePct: 1, direction: "higher" }), "flat");
  assert.equal(changeTone({ changePct: null, direction: "higher" }), null);
  assert.equal(formatChange(-66.9), "-67%");
  assert.equal(formatChange(4.25), "+4.3%");
});

test("the Analyse focus leads with the red tiles", () => {
  const base = { unit: "usd" as const, direction: "higher" as const, baseline: 1, benchmarkRatio: null, historyScore: null, benchmarkScore: null, space: "marketing", section: "traffic" };
  const section: ScoredSection = {
    id: "traffic", label: "Traffic sources", space: "marketing", score: 30, status: "down",
    metrics: [
      { ...base, key: "google_ads", label: "Google Ads", value: 686, changePct: -11, score: 39, status: "down" },
      { ...base, key: "partnerships", label: "Partnerships", value: 13, changePct: -90, score: 0, status: "critical" },
      { ...base, key: "social", label: "Social media", value: 60, changePct: 12, score: 62, status: "up" },
    ],
  };
  const focus = analysisFocus(section, { days: 30, baseline: "yoy", baselineDays: 30, start: "", end: "" });
  assert.ok(focus.indexOf("Partnerships") < focus.indexOf("Google Ads"));
  assert.ok(!focus.includes("Social media"));
  assert.match(focus, /same period last year/);
});

test("traffic share reads as % of visits and of sales", () => {
  const share = { sessions: 26.4, revenue: 24.8, baselineSessions: 31.2, baselineRevenue: 28.05 };
  assert.equal(formatShare(share), "26% of visits · 25% of sales");
  assert.equal(formatShare({ ...share, sessions: 0.4, revenue: 0 }), "<1% of visits · 0% of sales");
  assert.equal(formatShare(undefined), null);
  assert.equal(formatShareHistory(share, "last year"),
    "Share of visits 26.4% (last year 31.2%) · share of sales 24.8% (last year 28.1%)");
  assert.equal(formatShareHistory({ ...share, baselineSessions: null }, "last year"), null);
});
