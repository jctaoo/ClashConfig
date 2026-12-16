import { deflateRawSync, inflateRawSync } from "node:zlib";
import { expect, test, vi } from "vitest";
import worker from "../src/index";
import { decodeSubscription, encodeSubscription, SubscriptionTooLargeError } from "../src/subscription/codec";
import { logLevels, type SubscriptionParams } from "../src/subscription/params";

const sub = "https://example.invalid/订阅?key=a+b%2Fc&format=1";
const settings: SubscriptionParams = {
  sub,
  convert: true,
  nameserver: "direct",
  rules: "always-resolve",
  quic: false,
  level: "info",
  regions: "HK,JP",
  rate: 2,
  filter: "a\0~0|测试",
  landing: [
    {
      name: "出口~A",
      region: "sg",
      viaRegion: "hk",
      proxy: { type: "socks5", server: "a.example", port: 1, username: "", password: "~\0🔑", udp: false },
    },
    {
      name: "出口B",
      viaRegion: "jp",
      proxy: { type: "socks5", server: "b.example", port: 65535, udp: true },
    },
    {
      name: "出口C",
      viaRegion: "hk",
      proxy: { type: "socks5", server: "c.example", port: 1080, password: "" },
    },
  ],
};

// 固定 v1 字节布局，避免编码器和解码器同步改动时悄悄破坏已导入的链接。
const wire = [
  "30",
  sub,
  "HK,JP",
  "2",
  "a~0~~0|测试",
  "出口~~A",
  "出口B",
  "出口C",
  "hk",
  "jp",
  "hk",
  "a.example",
  "b.example",
  "c.example",
  "1",
  "65535",
  "1080",
  "",
  "",
  "",
  "~~~0🔑",
  "",
  "",
  "7",
  "12",
  "2",
  "sg",
  "",
  "",
].join("\0");

function compressed(text: string | Uint8Array) {
  return "1." + deflateRawSync(text).toString("base64url");
}

test("v1 columns interoperate with raw DEFLATE and preserve absent, empty and false options", async () => {
  const payload = await encodeSubscription(settings);
  expect(payload).toMatch(/^1\.[a-zA-Z0-9_-]+$/);
  expect(inflateRawSync(Buffer.from(payload.slice(2), "base64url")).toString()).toBe(wire);
  expect(await decodeSubscription(compressed(wire))).toStrictEqual(settings);
});

test("short addresses use the same DEFLATE format and omit disabled fields", async () => {
  const payload = await encodeSubscription({
    ...settings,
    sub: "https://x.io",
    convert: false,
  });
  expect(payload).toMatch(/^1\./);
  const text = inflateRawSync(Buffer.from(payload.slice(2), "base64url")).toString();
  expect(text.split("\0")).toEqual(["1", "https://x.io", "", "", ""]);
});

test.each(logLevels)("preserves %s and the DNS and QUIC flags", async (level) => {
  const params = { ...settings, level };
  expect(await decodeSubscription(await encodeSubscription(params))).toStrictEqual(params);
});

test("accepts exactly 64 KiB and stops reading a larger inflated stream", async () => {
  const header = ["0", sub, "", "", ""].join("\0");
  const text = header + "x".repeat(65536 - Buffer.byteLength(header));
  expect((await decodeSubscription(compressed(text))).filter).toBe(text.slice(header.length));
  await expect(decodeSubscription(compressed(text + "x"))).rejects.toBeInstanceOf(SubscriptionTooLargeError);
});

test("invalid, repeated and mixed payloads return 400 without upstream requests or credential echoes", async () => {
  const header = ["0", sub, "", "", ""];
  const valid = compressed(wire);
  const bad = [
    "",
    "2." + valid.slice(2),
    "1.not+base64",
    "1.AA",
    "1.AA==",
    compressed(Uint8Array.of(255)),
    ...[
      ["0", sub],
      ["80", sub, "", "", ""],
      ["1", sub, "hk", "", ""],
      ["0", "invalid-address", "", "", ""],
      ["0", sub, "", "-1", ""],
      ["0", sub, "", "", "oops~q"],
      [...header, "missing"],
      [...header, "name", "hk", "host", "0", "", "", "0", "sg"],
      [...header, "name", "hk", "host", "443", "", "", "8", "sg"],
      [...header, "name", "hk", "host", "443", "", "secret", "0", "sg"],
    ].map((fields) => compressed(fields.join("\0"))),
    compressed(header.join("\0") + "x".repeat(65536)),
    valid + "&p=" + valid,
    valid + "&sub=secret",
    valid + "&landing=secret",
    valid + "&convert=false",
  ];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected upstream request"));
  const logs = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    for (const payload of bad) {
      const response = await worker.fetch(
        new Request("https://worker.invalid/sub?p=" + payload, {
          headers: { "User-Agent": "clash-verge/v2.4.2" },
        }),
      );
      expect(response.status).toBe(400);
      expect(await response.text()).not.toMatch(/secret|example\.invalid|出口/);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.stringify(logs.mock.calls)).not.toContain(valid);
  } finally {
    fetchMock.mockRestore();
    logs.mockRestore();
  }
});
