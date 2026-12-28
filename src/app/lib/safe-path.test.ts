import { test } from "node:test";
import assert from "node:assert/strict";
import { safePath } from "./safe-path.ts";

test("a page on this site is kept", () => {
  for (const p of ["/studio", "/studio/new?tour=1", "/a/b#c"]) assert.equal(safePath(p), p);
});

test("another site, or a script, is never followed", () => {
  for (const p of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "\\\\evil.example", "javascript:alert(1)", "evil.example", "", null, undefined, "/a\\b"]) {
    assert.equal(safePath(p), "/dashboard", String(p));
  }
});
