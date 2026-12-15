import assert from "node:assert/strict";
import { test } from "vitest";
import { buildSubscriptionLink, buildSubscriptionPath } from "../src/client/lib/subscription-link";
import { canEncodeSubscriptionQrCode } from "../src/client/lib/subscription-qr-code";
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
  landingProxies: [],
};

test.each([
  [2953, true, false, true],
  [2954, false, false, true],
  [8000, false, false, true],
  [8001, false, true, true],
  [16384, false, true, true],
  [16385, false, true, false],
] as const)("checks the complete encoded URL at %i bytes", (size, qr, warn, usable) => {
  const origin = "https://worker.example.invalid";
  const values = { ...formValues, filter: "香港+" };
  const base = origin + buildSubscriptionPath(values);
  const filter = values.filter + "x".repeat(size - Buffer.byteLength(base));
  const result = buildSubscriptionLink({ ...values, filter }, origin);
  assert.equal(result.bytes, size);
  assert.equal(canEncodeSubscriptionQrCode(result.bytes), qr);
  assert.equal(Boolean(result.warning), warn);
  assert.equal(Boolean(result.link), usable);
});

test("does not build a link for a blank subscription address", () => {
  assert.equal(buildSubscriptionPath({ ...formValues, subUrl: " \t" }), "");
});

test.each([
  "example.invalid/sub",
  "https:/example.invalid/sub",
  "https:///example.invalid/sub",
  "https://",
  "https://example.invalid:99999/sub",
  "https://example.invalid/sub with spaces",
  "https://example.invalid/sub\nhttps://example.invalid/another",
  "clash://install-config?url=https://example.invalid/sub",
  "data:application/yaml",
])("does not build a link for an invalid subscription address %j", (subUrl) => {
  assert.equal(buildSubscriptionPath({ ...formValues, subUrl }), "");
});

test.each([
  "HTTP://example.invalid",
  "http://[2001:db8::1]:8080/sub%20config?token=a%2Bb",
  "data:application/yaml,proxies%3A%20%5B%5D",
])("preserves supported subscription address syntax %j", (subUrl) => {
  const path = buildSubscriptionPath({ ...formValues, subUrl });
  const url = new URL(path, "https://example.invalid");

  assert.equal(url.searchParams.get("sub"), btoa(subUrl));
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

test("omits disabled optimization parameters, including a rate that would fail query validation", () => {
  const path = buildSubscriptionPath({ ...formValues, convert: false, regions: "HK", rate: "0", filter: "trial" });
  const url = new URL(path, "https://example.invalid");

  assert.deepEqual(Object.fromEntries(url.searchParams), {
    sub: btoa(formValues.subUrl),
    convert: "false",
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
