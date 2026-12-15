import type { ConfigFormValues } from "@/client/stores/config-store";
import { LandingProxiesSchema } from "../../landingProxies";

const compatibilityWarningBytes = 8000;
const maxWorkerUrlBytes = 16 * 1024;

/** 按最终订阅地址（含站点域名和百分号编码）判断能否导入。 */
export function buildSubscriptionLink(values: ConfigFormValues, origin: string) {
  const path = buildSubscriptionPath(values);
  const link = path ? origin + path : "";
  const bytes = new TextEncoder().encode(link).length;
  if (bytes > maxWorkerUrlBytes) {
    return { link: "", bytes, warning: "订阅链接超过 16 KB，请减少配置或使用 Token。" };
  }

  const warning = bytes > compatibilityWarningBytes ? "部分客户端可能无法导入长链接，建议使用 Token。" : "";
  return { link, bytes, warning };
}

/** 校验订阅地址的格式，保留去掉首尾空白后的原始地址。 */
export function parseSubscriptionAddress(input: string) {
  const address = input.trim();
  if (!address) {
    return { status: "empty" } as const;
  }

  // URL 解析器可能补全 HTTP 地址的斜杠，Worker 也支持用逗号分隔元数据和内容的 data: 地址。
  const isHttpAddress = /^https?:\/\/[^/\\?#]/i.test(address) && !/[\\\u0000-\u0020\u007f]/.test(address);
  const isDataAddress = /^data:[^,]*,/i.test(address);
  if (!isHttpAddress && !isDataAddress) {
    return { status: "invalid" } as const;
  }

  try {
    new URL(address);
    return { status: "valid", address } as const;
  } catch {
    return { status: "invalid" } as const;
  }
}

function encodeSubscription(input: string) {
  try {
    return btoa(input);
  } catch {
    // btoa 只接受单字节字符，因此先把超出该范围的输入转换为 UTF-8 字节。
    const bytes = new TextEncoder().encode(input);
    const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
    return btoa(binary);
  }
}

/**
 * 把表单值转换为订阅转换接口 `/sub` 的相对路径。
 * 原始订阅地址以 Base64 写入 `sub`。关闭优化时省略优化参数。
 *
 * @returns 带查询参数的相对路径。订阅地址或启用的落地配置无效时，返回空字符串。
 */
export function buildSubscriptionPath(values: ConfigFormValues) {
  const { subUrl, convert } = values;
  const subscription = parseSubscriptionAddress(subUrl);
  if (subscription.status !== "valid") {
    return "";
  }

  const params = new URLSearchParams({
    sub: encodeSubscription(subscription.address),
    convert: String(convert),
  });

  // 接口会先校验参数，禁用的字段即使保留了无效值也不应影响导入。
  if (!convert) {
    return `/sub?${params.toString()}`;
  }

  if (values.landingProxies.length > 0) {
    const result = LandingProxiesSchema.safeParse(values.landingProxies);
    if (!result.success) {
      return "";
    }
    for (const landing of result.data) {
      params.append("landing", JSON.stringify(landing));
    }
  }

  const { dnsPolicy, quic, level, regions, rate, filter } = values;
  params.set("nameserver", dnsPolicy.nameserver);
  params.set("rules", dnsPolicy.rules);
  params.set("quic", String(quic));
  params.set("level", level);

  if (regions.trim()) {
    params.set("regions", regions.trim());
  }
  if (rate.trim()) {
    params.set("rate", String(parseInt(rate.trim(), 10)));
  }
  if (filter.trim()) {
    params.set("filter", filter.trim());
  }

  return `/sub?${params.toString()}`;
}
