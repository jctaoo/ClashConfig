import assert from "node:assert/strict";
import { test } from "vitest";
import { decodeSubscription } from "../src/subscription/codec";
import {
  buildSubscriptionLink,
  buildSubscriptionPath,
  checkSubscriptionLink,
} from "../src/client/lib/subscription-link";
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
  excludeInfoNodes: false,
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
  const base = origin + "/sub?p=1.";
  const result = checkSubscriptionLink(base + "a".repeat(size - Buffer.byteLength(base)));
  assert.equal(result.bytes, size);
  assert.equal(canEncodeSubscriptionQrCode(result.bytes), qr);
  assert.equal(Boolean(result.warning), warn);
  assert.equal(Boolean(result.link), usable);
});

test("does not build a link for a blank subscription address", async () => {
  assert.equal(await buildSubscriptionPath({ ...formValues, subUrl: " \t" }), "");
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
])("does not build a link for an invalid subscription address %j", async (subUrl) => {
  assert.equal(await buildSubscriptionPath({ ...formValues, subUrl }), "");
});

test.each([
  "HTTP://example.invalid",
  "http://[2001:db8::1]:8080/sub%20config?token=a%2Bb",
  "data:application/yaml,proxies%3A%20%5B%5D",
])("preserves supported subscription address syntax %j", async (subUrl) => {
  const params = await roundTrip({ ...formValues, subUrl });
  assert.equal(params.sub, subUrl);
});

async function roundTrip(values: ConfigFormValues) {
  const origin = "https://worker.example.invalid";
  const result = await buildSubscriptionLink(values, origin);
  const url = new URL(result.link);
  assert.equal(result.bytes, Buffer.byteLength(result.link));
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, "/sub");
  assert.deepEqual([...url.searchParams.keys()], ["p"]);
  return decodeSubscription(url.searchParams.get("p")!);
}

test("trims the subscription and omits blank optional parameters", async () => {
  const params = await roundTrip({ ...formValues, excludeInfoNodes: false, subUrl: " " + formValues.subUrl + " " });
  assert.equal(params.sub, formValues.subUrl);
  assert.equal(params.convert, true);
  assert.equal(params.nameserver, "direct");
  assert.equal(params.rules, "remote");
  assert.equal(params.quic, false);
  assert.equal(params.level, "warning");
  assert.equal(params.regions, undefined);
  assert.equal(params.rate, undefined);
  assert.equal(params.filter, undefined);
});

test("combines information node filtering with custom exclusions on normalized names", async () => {
  const params = await roundTrip({ ...formValues, excludeInfoNodes: true, filter: " ^test|trial$ " });
  assert.ok(params.filter);
  const excluded = new RegExp(params.filter);
  for (const name of [
    "剩余流量 123 45 gb",
    "距离下次重置还有 15 天",
    "套餐到期 2027 01 01",
    "到期时间 长期有效",
    "官网 https example com",
    "test hk",
    "jp trial",
  ]) {
    assert.match(name, excluded);
  }

  for (const name of ["香港 01 低流量倍率", "日本 02 不限流量", "官网专线", "hk test"]) {
    assert.doesNotMatch(name, excluded);
  }
});

test("disabled optimization ignores invalid fields and never packs credentials", async () => {
  const params = await roundTrip({
    ...formValues,
    convert: false,
    excludeInfoNodes: true,
    regions: "HK",
    rate: "0",
    filter: "trial",
    landingProxies: [{ name: "", viaRegion: "hk", proxy: { type: "socks5", server: "", port: 0, password: "secret" } }],
  });
  assert.equal(params.convert, false);
  assert.equal(params.regions, undefined);
  assert.equal(params.rate, undefined);
  assert.equal(params.filter, undefined);
  assert.deepEqual(params.landing, []);
});

test("preserves Unicode subscriptions and serializes optional filters", async () => {
  const subscription = "https://example.invalid/订阅";
  const params = await roundTrip({
    ...formValues,
    subUrl: subscription,
    excludeInfoNodes: false,
    regions: " HK,JP ",
    rate: " 02 ",
    filter: " (?i)\\b(test|trial)\\b ",
  });
  assert.equal(params.sub, subscription);
  assert.equal(params.regions, "HK,JP");
  assert.equal(params.rate, 2);
  assert.equal(params.filter, "(?i)\\b(test|trial)\\b");
});

test("rejects oversized input before compression even when it repeats", async () => {
  const result = await buildSubscriptionLink({ ...formValues, filter: "a".repeat(65536) }, "https://worker.example");
  assert.equal(result.link, "");
  assert.match(result.warning, /64 KB/);
});
