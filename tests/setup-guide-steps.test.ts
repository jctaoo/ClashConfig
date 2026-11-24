import assert from "node:assert/strict";
import { test } from "vitest";
import { getReachableGuideStep, isGuideStepId } from "../src/client/pages/setup-guide/setup-guide-steps";

test("only recognizes configured guide step IDs from the URL", () => {
  assert.equal(isGuideStepId("subscription"), true);
  assert.equal(isGuideStepId("risk"), true);
  assert.equal(isGuideStepId(undefined), false);
  assert.equal(isGuideStepId("unknown"), false);
  assert.equal(isGuideStepId("constructor"), false);
});

test.each([
  [{}, "usage"],
  [{ usage: "strict" }, "privacy"],
  [{ usage: "strict", privacy: "flexible" }, "privacy"],
  [{ usage: "strict", privacy: "protect" }, "risk"],
] as const)("resolves the risk URL with selections %j to %s", (selections, expectedStep) => {
  assert.equal(getReachableGuideStep("risk", selections), expectedStep);
});
