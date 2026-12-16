import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import worker from "../src/index";
import { checkUserAgent, ClientCoreType, ClientType } from "../src/client";
import { extractNodeDnsPolicy, nodeDnsConfig } from "../src/convert/node-dns-policy";
import { dumpYAML, parseYAML } from "../src/utils";
import { dnsOverHttpsServers } from "../src/convert/dns-policy";
import { env, type KvEntry } from "./fixtures/cloudflare-workers";
import type { AnyJson } from "../src/convert/type";

vi.mock("../src/geo/geoHelper", () => ({
  extractGeoDomains: async () => ({ private: ["+.lan"], "connectivity-check": [] }),
}));

const resolver = "tcp://dns.airport.example:5353";
const suffix = "+.airport.example";
const hosts = ["hk.airport.example", "jp.other.example", "192.0.2.10"];
const subscription = {
  proxies: hosts.map((server, i) => ({ name: ["HK One", "JP One", "HK Two"][i], type: "socks5", server, port: 1080 })),
  dns: {
    "nameserver-policy": {
      [suffix]: resolver,
      "+.unrelated.example": "1.1.1.1",
      "geosite:cn": "1.0.0.1",
      "192.0.2.10": "8.8.8.8",
    },
  },
};

test("custom servers use domestic DoH without inheriting the subscription resolver", () => {
  const defaults = ["192.0.2.53"];
  const nodes = extractNodeDnsPolicy({ "proxy-server-nameserver": defaults }, subscription.proxies, [
    "Custom.example",
    "custom.example",
    "192.0.2.42",
    "2001:db8::1",
    "hk.airport.example",
  ]);

  const { proxyDns } = nodeDnsConfig(nodes, ClientCoreType.Mihomo, true);
  assert.deepEqual(proxyDns, {
    "proxy-server-nameserver": defaults,
    "proxy-server-nameserver-policy": { "custom.example": dnsOverHttpsServers.domestic },
  });
});

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected upstream request"));
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function generate(ua: string, dns: AnyJson = subscription.dns, query = "") {
  vi.mocked(fetch).mockResolvedValueOnce(new Response(dumpYAML({ ...subscription, dns })));
  const url = new URL("/sub", "https://worker.example");
  url.search = query;
  url.searchParams.set("sub", "https://airport.example/sub");
  const response = await worker.fetch(new Request(url, { headers: { "X-Preview-UA": ua } }));
  assert.equal(response.status, 200);
  return parseYAML(await response.text()) as AnyJson;
}

test.each(["Stash/5.0.0 Clash/1.9.0", "Stash/unknown", "Stash/3.6"])(
  "legacy %s keeps suffix and public defaults",
  async (ua) => {
    const { dns, rules } = await generate(ua);
    assert.equal(dns["follow-rule"], true);
    assert.deepEqual(dns["nameserver-policy"], {
      "+.lan": "system",
      [suffix]: resolver,
      [hosts[1]]: dnsOverHttpsServers.domestic,
    });
    assert.deepEqual(dns.nameserver, dnsOverHttpsServers.domestic);
    assert.equal(dns["proxy-server-nameserver"], undefined);
    assert.equal(dns["proxy-server-nameserver-policy"], undefined);
    assert.equal(rules[0], "DOMAIN,dns.airport.example,DIRECT");
  },
);

test("legacy Stash assigns domestic DoH to every node domain when the airport provides no DNS settings", async () => {
  const { dns } = await generate("Stash/5.0.0", {});
  assert.deepEqual(dns["nameserver-policy"], {
    "+.lan": "system",
    [hosts[0]]: dnsOverHttpsServers.domestic,
    [hosts[1]]: dnsOverHttpsServers.domestic,
  });
});

const mihomo = (version: string) => `Mihomo Meta v${version} windows amd64 with go1.24.7 test`;

test.each(["Stash/3.6", "Stash/5.0.0", "Stash/unknown", mihomo("1.19.19")])(
  "legacy %s maps node policies and unmatched UDP landings to nameserver-policy",
  async (ua) => {
    const params = new URLSearchParams();
    for (const server of ["private.airport.example", "private.other.example"]) {
      const proxy = { type: "socks5", server, port: 1080, udp: true };
      params.append("landing", JSON.stringify({ name: server, viaRegion: "hk", proxy }));
    }

    const { dns } = await generate(ua, { "proxy-server-nameserver-policy": { [suffix]: resolver } }, params.toString());
    assert.equal(dns["proxy-server-nameserver"], undefined);
    assert.equal(dns["proxy-server-nameserver-policy"], undefined);
    const policy = dns["nameserver-policy"];
    assert.equal(policy[suffix], resolver);
    assert.equal(policy[hosts[0]], undefined);
    assert.deepEqual(policy[hosts[1]], dnsOverHttpsServers.domestic);
    assert.deepEqual(policy["private.airport.example"], dnsOverHttpsServers.domestic);
    assert.deepEqual(policy["private.other.example"], dnsOverHttpsServers.domestic);
    if (ua.startsWith("Stash")) {
      assert.equal(dns["follow-rule"], true);
      assert.equal(policy["+.lan"], "system");
    } else {
      assert.equal(dns["respect-rules"], false);
      assert.equal(policy["geosite:private"], "system");
    }
  },
);

test("client detection keeps the platform separate from DNS capability", () => {
  assert.deepEqual(checkUserAgent(mihomo("1.19.19")), {
    clientType: ClientType.MihomoBare,
    clientPlatform: "windows",
    supportsNodePolicy: false,
  });
  assert.equal(checkUserAgent("clash-verge/v2.4.2")?.supportsNodePolicy, undefined);
  assert.equal(checkUserAgent("Mozilla/5.0"), null);
});

test.each(["Stash/5.1.0", "Stash/5.10", "Stash/6.0.0", "clash-verge/v2.4.2", mihomo("1.19.20")])(
  "native %s isolates node DNS",
  async (ua) => {
    const { dns, rules } = await generate(ua);
    assert.equal(dns[ua.startsWith("Stash") ? "follow-rule" : "respect-rules"], true);
    assert.deepEqual(dns["proxy-server-nameserver-policy"], { [suffix]: resolver });
    assert.deepEqual(dns["proxy-server-nameserver"], dnsOverHttpsServers.domestic);
    assert.equal(dns["nameserver-policy"][suffix], undefined);
    assert.equal(rules[0], "DOMAIN,dns.airport.example,DIRECT");
  },
);

test("older Mihomo orders airport domains before geosite and preserves ECS on rule-routed DoH", async () => {
  const { dns } = await generate(mihomo("1.19.14"));
  assert.equal(dns["proxy-server-nameserver"], undefined);
  assert.equal(dns["respect-rules"], false);
  assert.deepEqual(dns["direct-nameserver"], dnsOverHttpsServers.domestic);
  assert.equal(dns["direct-nameserver-follow-policy"], false);
  const policy = dns["nameserver-policy"];
  assert.equal(Object.keys(policy)[0], suffix);
  assert.equal(policy[suffix], resolver);
  assert.deepEqual(policy[hosts[1]], dnsOverHttpsServers.domestic);
  assert.ok(dns.nameserver.includes("https://8.8.4.4/dns-query#ecs=1.1.1.1/24&ecs-override=true&RULES"));
});

test("older Mihomo assigns explicit airport defaults only to unmatched nodes", async () => {
  const defaults = ["192.0.2.53"];
  const { dns } = await generate(mihomo("1.19.19"), {
    ...subscription.dns,
    "proxy-server-nameserver": defaults,
  });
  const policy = dns["nameserver-policy"];
  assert.equal(dns["proxy-server-nameserver"], undefined);
  assert.equal(policy[suffix], resolver);
  assert.equal(policy[hosts[0]], undefined);
  assert.deepEqual(policy[hosts[1]], defaults);
});

test.each(["1.19.19", "1.19.20"])(
  "Mihomo %s uses only the default node resolver when the airport provides no DNS settings",
  async (version) => {
    const { dns } = await generate(mihomo(version), {});
    assert.equal(dns["respect-rules"], true);
    assert.deepEqual(dns["proxy-server-nameserver"], dnsOverHttpsServers.domestic);
    assert.equal(dns["proxy-server-nameserver-policy"], undefined);
    for (const host of hosts) {
      assert.equal(dns["nameserver-policy"][host], undefined);
    }
  },
);

test("older Mihomo keeps airport defaults when no node matches the dedicated policy", async () => {
  const defaults = ["192.0.2.53"];
  const { dns, rules } = await generate(mihomo("1.19.19"), {
    ...subscription.dns,
    "proxy-server-nameserver": defaults,
    "proxy-server-nameserver-policy": { "+.unused.example": resolver },
  });
  assert.deepEqual(dns["proxy-server-nameserver"], defaults);
  assert.equal(dns["proxy-server-nameserver-policy"], undefined);
  assert.equal(dns["respect-rules"], true);
  assert.equal(rules[0], "IP-CIDR,192.0.2.53/32,DIRECT,no-resolve");
  assert.ok(!rules.some((rule: string) => rule.includes("dns.airport.example")));
});

test("exact rules retain their upstream even when a suffix also matches", async () => {
  const source = {
    "nameserver-policy": {
      [hosts[0]]: "tcp://dns.special.example:53",
      [suffix]: resolver,
      "+.port.example": "8.8.8.8",
    },
  };
  const { dns } = await generate("Stash/5.0.0", source);
  assert.deepEqual(dns["nameserver-policy"], {
    "+.lan": "system",
    [hosts[0]]: "tcp://dns.special.example:53",
    [suffix]: resolver,
    [hosts[1]]: dnsOverHttpsServers.domestic,
  });
});

test("explicit upstreams replace public defaults and take precedence over ordinary rules", async () => {
  const defaults = ["192.0.2.53", "tls://[2001:db8::53]:853"];
  const dedicated = { "*.airport.example": [resolver, "https://dns.airport.example/dns-query"] };
  const source = {
    ...subscription.dns,
    "proxy-server-nameserver": defaults,
    "proxy-server-nameserver-policy": dedicated,
  };
  const { dns, rules } = await generate("clash-verge/v2.4.2", source, "nameserver=direct");
  assert.deepEqual(dns["proxy-server-nameserver"], defaults);
  assert.deepEqual(dns["proxy-server-nameserver-policy"], dedicated);
  assert.deepEqual(rules.slice(0, 3), [
    "IP-CIDR,192.0.2.53/32,DIRECT,no-resolve",
    "IP-CIDR6,2001:db8::53/128,DIRECT,no-resolve",
    "DOMAIN,dns.airport.example,DIRECT",
  ]);
  assert.equal(rules.filter((rule: string) => rule.includes("dns.airport.example")).length, 1);

  const legacy = await generate("Stash/5.0", source);
  assert.deepEqual(legacy.dns["nameserver-policy"], { "+.lan": "system", ...dedicated, [hosts[1]]: defaults });
});

test("filtered nodes leave no unrelated DNS policies or direct routes", async () => {
  const { dns, rules } = await generate("Stash/5.1", subscription.dns, "regions=JP");
  assert.equal(dns["proxy-server-nameserver-policy"], undefined);
  assert.ok(!rules.some((rule: string) => rule.includes("dns.airport.example")));
});

test("Token subscriptions use the requesting Stash version even on a KV cache hit", async () => {
  const token = "sk-" + "x".repeat(32);
  const cached = JSON.stringify({ content: subscription, headers: { rawHeaders: {} } });
  const info = JSON.stringify({ token, label: "DNS", url: "https://airport.example/sub", filter: { label: "test" } });
  vi.spyOn(env.KV, "getWithMetadata").mockImplementation(
    async (keys: string[]) =>
      new Map<string, KvEntry>(
        keys.map((key) => [
          key,
          key.startsWith("kv:")
            ? { value: info, metadata: { updatedAt: 1 } }
            : { value: cached, metadata: { kvUpdatedAt: 1 } },
        ]),
      ),
  );
  for (const version of ["5.0.0", "5.1.0"]) {
    const response = await worker.fetch(
      new Request("https://worker.example/" + token, { headers: { "User-Agent": "Stash/" + version } }),
    );
    assert.equal(response.status, 200);
    const { dns } = parseYAML(await response.text()) as AnyJson;
    const key = version === "5.0.0" ? "nameserver-policy" : "proxy-server-nameserver-policy";
    assert.equal(dns[key][suffix], resolver);
  }
});
