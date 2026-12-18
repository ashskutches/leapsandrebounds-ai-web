import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agentNameLabel, isStudioAgentName, LEGACY_STUDIO_AGENT_NAME, RAILWAY_API_HOST,
  RAILWAY_API_ORIGIN, STUDIO_AGENT_NAME,
} from "./apiIdentity.ts";

test("studio images are recognised under the new and the legacy agent_name", () => {
  assert.equal(isStudioAgentName(STUDIO_AGENT_NAME), true);
  assert.equal(isStudioAgentName(LEGACY_STUDIO_AGENT_NAME), true);
  assert.equal(isStudioAgentName("content-agent"), false);
  assert.equal(isStudioAgentName(null), false);
});

test("agentNameLabel drops this app's prefix in either spelling", () => {
  assert.equal(agentNameLabel(STUDIO_AGENT_NAME), "studio");
  assert.equal(agentNameLabel(LEGACY_STUDIO_AGENT_NAME), "studio");
  assert.equal(agentNameLabel("seo-agent"), "seo-agent");
});

test("the Railway origin is Railway's generated domain and must not drift", () => {
  assert.equal(RAILWAY_API_ORIGIN, "https://gravity-claw-production-fb9e.up.railway.app");
  assert.equal(RAILWAY_API_HOST, "gravity-claw-production-fb9e.up.railway.app");
});
