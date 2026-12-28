import { test } from "node:test";
import assert from "node:assert/strict";
import { canAccess, landingFor, isAgencyUpstream, HOME } from "./access.ts";

test("every signed-in tier opens the dashboard and both studios", () => {
  for (const tier of ["guest", "teammate", "admin"] as const) {
    assert.equal(canAccess(tier, "/dashboard"), true);
    assert.equal(canAccess(tier, "/studio"), true);
    assert.equal(canAccess(tier, "/studio/anything"), true);
    assert.equal(canAccess(tier, "/videos"), true);
  }
});

test("a path nobody listed is closed, and a lookalike prefix does not match", () => {
  assert.equal(canAccess("admin", "/settings"), false);
  assert.equal(canAccess("admin", "/studio-old"), false);
  assert.equal(canAccess("admin", "/"), false);
});

test("the agency tier has no screen and no upstream", () => {
  assert.equal(canAccess("agency", "/dashboard"), false);
  assert.equal(isAgencyUpstream("/admin/studio/options"), false);
});

test("everyone lands on the dashboard", () => {
  assert.equal(landingFor("guest"), HOME);
  assert.equal(HOME, "/dashboard");
});
