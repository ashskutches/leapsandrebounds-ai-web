import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLogin, parseAccounts, loginConfigured } from "./logins.ts";

const USERS = JSON.stringify([
  { id: "Ash", password: "correct-horse-1", role: "admin", name: "Ash" },
  { id: "sam@example.com", password: "another-pass-2" },
  { id: "x", password: "long-enough-pass" },          // id too short: dropped
  { id: "weak", password: "short" },                   // password too short: dropped
]);

test("accounts are read, lower-cased and the unusable ones dropped", () => {
  const list = parseAccounts(USERS);
  assert.deepEqual(list.map(a => a.id), ["ash", "sam@example.com"]);
  assert.equal(list[1]!.role, "teammate");
  assert.equal(list[1]!.name, "sam@example.com");
  assert.deepEqual(parseAccounts("not json"), []);
});

test("the right ID and password sign in; anything else does not", () => {
  const env = { LOGIN_USERS: USERS, DASHBOARD_PASSWORD: "team-password-9" };
  assert.deepEqual(checkLogin(" ASH ", "correct-horse-1", env), { role: "admin", user: { id: "local:ash", username: "Ash", avatar: null } });
  assert.equal(checkLogin("ash", "another-pass-2", env), null);        // someone else's password
  assert.equal(checkLogin("nobody", "correct-horse-1", env), null);
  assert.equal(checkLogin("ash", "", env), null);
  // With accounts defined, the shared password alone is no longer a way in.
  assert.equal(checkLogin("ash", "team-password-9", env), null);
});

test("without accounts, the shared passwords work with any ID and never match an empty one", () => {
  const env = { DASHBOARD_PASSWORD: "team-password-9", ADMIN_PASSWORD: "" };
  assert.equal(checkLogin("parth", "team-password-9", env)?.role, "teammate");
  assert.equal(checkLogin("parth", "team-password-9", env)?.user.username, "parth");
  assert.equal(checkLogin("parth", "", env), null);
  assert.equal(checkLogin("", "team-password-9", env), null);
  assert.equal(checkLogin("parth", "admin-pass-123", { ADMIN_PASSWORD: "admin-pass-123" })?.role, "admin");
  assert.equal(loginConfigured({}), false);
  assert.equal(loginConfigured(env), true);
});
