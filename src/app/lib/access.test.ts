import { test } from "node:test";
import assert from "node:assert/strict";

import { LEGACY_CC_TABS, LEGACY_SOCIAL_TABS, canAccess, landingFor } from "./access.ts";

test("each tier lands on a Command Center tab it can open", () => {
  for (const tier of ["guest", "teammate", "admin"] as const) {
    assert.ok(canAccess(tier, landingFor(tier)), `${tier} → ${landingFor(tier)}`);
  }
  assert.equal(landingFor("admin"), "/dashboard");
  assert.equal(landingFor("teammate"), "/dashboard/overview");
});

test("the revenue tabs stay admin-only; Overview is the teammate's", () => {
  assert.equal(canAccess("teammate", "/dashboard"), false);
  assert.equal(canAccess("teammate", "/dashboard/profitability"), false);
  assert.equal(canAccess("teammate", "/dashboard/overview"), true);
  assert.equal(canAccess("guest", "/dashboard/overview"), false);
});

test("every old ?tab= link has a route", () => {
  assert.deepEqual(Object.keys(LEGACY_CC_TABS).sort(), ["glance", "overview", "profitability"]);
  for (const href of Object.values(LEGACY_CC_TABS)) assert.ok(canAccess("admin", href));
});

test("old /social?tab= links all go to a page a teammate can open", () => {
  assert.deepEqual(Object.keys(LEGACY_SOCIAL_TABS).sort(), ["conn", "creative", "ideas", "insights", "perf", "posts", "video"]);
  for (const href of Object.values(LEGACY_SOCIAL_TABS)) {
    assert.ok(canAccess("teammate", href), href);
    // Social stays closed to guests; Video moved to Content, which is open to every tier.
    if (href.startsWith("/social")) assert.equal(canAccess("guest", href), false, href);
  }
  assert.equal(LEGACY_SOCIAL_TABS.video, "/content/video");
});
