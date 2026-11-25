import { describe, expect, it } from "vitest";
import {
  buildDnsPolicyScene,
  compactGeometry,
  evaluateCubic,
  horizontalGeometry,
} from "../src/client/pages/home/dns-policy-visualizer-data";

describe("buildDnsPolicyScene", () => {
  it("routes unmatched site to proxy without local DNS lookup under remote rule + proxy fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "proxy");

    expect(scene.resolvesByIp).toBe(false);
    expect(scene.usesLocalDns).toBe(false);
    expect(scene.packetDestination).toBe("proxy");
    expect(scene.mechanismCue).toBe("域名直接交给代理端解析");
    expect(scene.stations.dns.badge).toBe("本次跳过");
    expect(scene.stations.gate.rows[0]?.value).toBe("GEOIP,CN,🇨🇳 国内网站,no-resolve");
    expect(scene.stations.proxy.badge).toBe("本次去向");
  });

  it("shows direct-dial domestic DNS lookup under remote rule + direct fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "direct");

    expect(scene.resolvesByIp).toBe(false);
    expect(scene.usesLocalDns).toBe(true);
    expect(scene.localDnsTone).toBe("domestic");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.mechanismCue).toBe("规则跳过解析，直连建连仍查国内 DNS");
    expect(scene.stations.dns.badge).toBe("建连时查询");
    expect(scene.stations.dns.rows[0]?.value).toContain("direct-nameserver");
    expect(scene.stations.direct.badge).toBe("本次去向");
  });

  it("queries international DoH and diverts to direct under strict + always-resolve", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "always-resolve" }, "proxy");

    expect(scene.resolvesByIp).toBe(true);
    expect(scene.usesDomesticDns).toBe(false);
    expect(scene.usesLocalDns).toBe(true);
    expect(scene.localDnsTone).toBe("direct");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.mechanismCue).toBe("为了判断分流，先查一次 IP");
    expect(scene.stations.dns.badge).toBe("分流前查询");
    expect(scene.stations.dns.rows[1]?.value).toContain("cloudflare-dns.com");
    expect(scene.stations.gate.rows[0]?.value).toBe("GEOIP,CN,🇨🇳 国内网站");
    expect(scene.stations.direct.badge).toBe("本次去向");
    expect(scene.stations.direct.rows[1]?.value).toContain("direct-nameserver");
  });

  it("queries domestic DoH and notes domestic query exposure under direct + always-resolve", () => {
    const scene = buildDnsPolicyScene({ nameserver: "direct", rules: "always-resolve" }, "proxy");

    expect(scene.resolvesByIp).toBe(true);
    expect(scene.usesDomesticDns).toBe(true);
    expect(scene.localDnsTone).toBe("domestic");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.stations.dns.rows[1]?.value).toContain("223.5.5.5");
    expect(scene.resultSentence).toContain("国内 DNS");
  });
});

describe("branch geometry continuity", () => {
  it("starts both branch rails directly from the central gate hub", () => {
    for (const geometry of [horizontalGeometry, compactGeometry]) {
      expect(evaluateCubic(geometry.entryPath, 1)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.directPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 1)).toEqual(geometry.proxyPath.p3);
      expect(evaluateCubic(geometry.directPath, 1)).toEqual(geometry.directPath.p3);
    }
  });
});
