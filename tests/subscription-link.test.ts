import assert from "node:assert/strict";
import { test } from "vitest";
import { buildSubscriptionPath } from "../src/client/pages/home/subscription-link";
import type { ConfigFormValues } from "../src/client/stores/config-store";

const formValues: ConfigFormValues = {
  subUrl: "https://example.invalid/sub?token=a+b&format=clash",
  dnsPolicy: { nameserver: "direct", rules: "remote" },
  convert: true,
  quic: false,
  level: "warning",
  regions: " ",
  rate: " ",
  filter: " ",
};

test("does not build a link for a blank subscription address", () => {
  assert.equal(buildSubscriptionPath({ ...formValues, subUrl: " \t" }), "");
});

test("encodes the trimmed subscription and omits blank optional parameters", () => {
  const path = buildSubscriptionPath({ ...formValues, subUrl: ` ${formValues.subUrl} ` });
  const url = new URL(path, "https://example.invalid");

  assert.equal(url.pathname, "/sub");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    sub: btoa(formValues.subUrl),
    convert: "true",
    nameserver: "direct",
    rules: "remote",
    quic: "false",
    level: "warning",
  });
});

test("preserves Unicode subscription encoding and serializes optional filters", () => {
  const subscription = "https://example.invalid/订阅";
  const path = buildSubscriptionPath({
    ...formValues,
    subUrl: subscription,
    regions: " HK,JP ",
    rate: " 02 ",
    filter: " (?i)\\b(test|trial)\\b ",
  });
  const params = new URL(path, "https://example.invalid").searchParams;

  assert.equal(params.get("sub"), Buffer.from(subscription, "utf8").toString("base64"));
  assert.equal(params.get("regions"), "HK,JP");
  assert.equal(params.get("rate"), "2");
  assert.equal(params.get("filter"), "(?i)\\b(test|trial)\\b");
});
