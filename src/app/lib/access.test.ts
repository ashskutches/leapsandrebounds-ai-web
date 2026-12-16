import { test } from "node:test";
import assert from "node:assert/strict";

import { LEGACY_CC_TABS, LEGACY_SOCIAL_TABS, canAccess, isAgencyUpstream, landingFor } from "./access.ts";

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
    assert.ok(href === "/social" || href.startsWith("/social/"), href);
    assert.equal(canAccess("guest", href), false, href);
  }
  assert.equal(LEGACY_SOCIAL_TABS.video, "/social/youtube/create");
});

test("the agency reaches Facebook Ads and nothing else", () => {
  for (const p of ["/marketing/facebook", "/marketing/facebook/studio", "/marketing/facebook/studio/abc"]) {
    assert.ok(canAccess("agency", p), p);
  }
  // Not the rest of Marketing, and not the guest lobby either: the agency is outside the nesting.
  for (const p of ["/", "/marketing", "/marketing/ads", "/marketing/facebookx", "/content", "/research",
                   "/agents", "/quick-run", "/chats", "/dashboard", "/dashboard/overview", "/social", "/orders"]) {
    assert.equal(canAccess("agency", p), false, p);
  }
  assert.equal(landingFor("agency"), "/marketing/facebook");
  assert.ok(canAccess("agency", landingFor("agency")));
});

test("the team still reaches Facebook Ads", () => {
  assert.ok(canAccess("teammate", "/marketing/facebook/studio"));
  assert.ok(canAccess("admin", "/marketing/facebook"));
  assert.equal(canAccess("guest", "/marketing/facebook"), false);
});

test("the agency's API calls are limited to admin/fb-ads", () => {
  assert.ok(isAgencyUpstream("admin/fb-ads/performance"));
  assert.ok(isAgencyUpstream("admin/fb-ads/images/123/verdict"));
  for (const p of ["admin/fb-ads", "admin/fb-adsx/performance", "admin/orders", "admin/agent-content",
                   "admin/fb-ads/../orders", "admin/support/tickets"]) {
    assert.equal(isAgencyUpstream(p), false, p);
  }
});
