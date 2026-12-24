import { test } from "node:test";
import assert from "node:assert/strict";
import { upstreamPathOf } from "./upstream-path.ts";

test("every spelling of an address is matched as the one the API serves", () => {
  for (const typed of ["admin/studio/batches/1", "admin/studio/Batches/1", "ADMIN/studio/batches/1/", "admin//studio/batches/1", "admin/x/../studio/batches/1", "admin/x/%2e%2e/studio/batches/1", "admin/studio/b%61tches/1"]) {
    assert.equal(upstreamPathOf(new URL(`/${typed}`, "http://api.test")), "admin/studio/batches/1", typed);
  }
});

test("a path that climbs out of admin is seen for what it is", () => {
  assert.equal(upstreamPathOf(new URL("/admin/../message", "http://api.test")), "message");
});
