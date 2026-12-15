export enum ClientType {
  Stash = 1,
  ClashXMeta,
  ClashVerge,
  ClashMetaForAndroid,
  ClashParty,
  UnknownClash,

  MihomoBare,
  FlClash,
}

export enum ClientCoreType {
  Mihomo = 1,
  ClashPremium,
}

export function clientCoreType(type: ClientType): ClientCoreType {
  switch (type) {
    case ClientType.Stash:
      return ClientCoreType.ClashPremium;
    case ClientType.ClashXMeta:
    case ClientType.ClashVerge:
    case ClientType.FlClash:
    case ClientType.ClashMetaForAndroid:
    case ClientType.MihomoBare:
    case ClientType.ClashParty:
    case ClientType.UnknownClash:
      return ClientCoreType.Mihomo;
  }
}

export function isBareCore(type: ClientType): boolean {
  return type === ClientType.MihomoBare;
}

export interface ClientInfo {
  clientType: ClientType;
  clientPlatform: string | null;
  /** 图形客户端只上报应用版本时，无法判断 Mihomo 内核能力。 */
  supportsNodePolicy?: boolean;
}

/**
 * 识别订阅客户端及其节点 DNS 能力。无法识别的 UA 返回 null。
 * - DEMO: stash on iOS: Stash/3.1.1 Clash/1.9.0
 * - DEMO: clash verge rev on Windows: clash-verge/v2.4.2
 * - DEMO: ClashX.meta on Mac: ClashX Meta/v1.4.24 (com.metacubex.ClashX.meta; build:622; macOS 26.0.0) Alamofire/5.10.2
 * - DEMO: Clash Meta on Android: ClashMetaForAndroid/2.11.16.Meta
 * - DEMO: Mihomo bare core: Mihomo Meta v1.19.14 windows amd64 with go1.24.7 Wed Sep 24 09:12:02 UTC 2025
 */
export function checkUserAgent(userAgent: string): ClientInfo | null {
  if (!userAgent) {
    return null;
  }

  // check stash
  if (userAgent.toLocaleLowerCase().startsWith("stash/")) {
    const version = /^stash\/(\d+)\.(\d+)(?:\.\d+)?(?=\s|$)/i.exec(userAgent);
    const major = Number(version?.[1]);
    const minor = Number(version?.[2]);
    return {
      clientType: ClientType.Stash,
      clientPlatform: null,
      supportsNodePolicy: major > 5 || (major === 5 && minor >= 1),
    };
  }

  if (userAgent.toLowerCase().startsWith("flclash/")) {
    return { clientType: ClientType.FlClash, clientPlatform: null };
  }

  // check clash verge rev
  if (userAgent.toLocaleLowerCase().startsWith("clash-verge/")) {
    return { clientType: ClientType.ClashVerge, clientPlatform: null };
  }

  // check clash party
  if (userAgent.toLocaleLowerCase().startsWith("mihomo.party/")) {
    return { clientType: ClientType.ClashParty, clientPlatform: null };
  }

  // check clashx.meta
  if (userAgent.toLocaleLowerCase().startsWith("clashx meta/")) {
    return { clientType: ClientType.ClashXMeta, clientPlatform: null };
  }

  // check clash meta for android
  if (userAgent.toLocaleLowerCase().startsWith("clashmetaforandroid/")) {
    return { clientType: ClientType.ClashMetaForAndroid, clientPlatform: null };
  }

  // match for mihomo bare core and get platform
  const mihomoBareCoreRegex = /Mihomo Meta v([\d.]+) (\w+) (\w+) with go([\d.]+) .*/;
  const mihomoBareCoreMatch = userAgent.match(mihomoBareCoreRegex);
  if (mihomoBareCoreMatch && mihomoBareCoreMatch.length >= 3) {
    const platform = mihomoBareCoreMatch[2].toLowerCase();
    const [major, minor, patch] = mihomoBareCoreMatch[1].split(".").map(Number);
    const supportsNodePolicy = major > 1 || (major === 1 && (minor > 19 || (minor === 19 && patch >= 20)));
    return { clientType: ClientType.MihomoBare, clientPlatform: platform, supportsNodePolicy };
  }

  // Other clash or mihomo client, Like:
  // ClashMi: ClashMeta/1.19.14; mihomo/1.19.14
  if (userAgent.toLocaleLowerCase().startsWith("clash")) {
    return { clientType: ClientType.UnknownClash, clientPlatform: null };
  }

  return null;
}
