import type { ConfigFormValues } from "@/client/stores/config-store";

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
 * 原始订阅地址以 Base64 写入 `sub`，地区、倍率和排除规则留空时省略。
 *
 * @returns 带查询参数的相对路径。订阅地址去除首尾空白后为空时，返回空字符串。
 */
export function buildSubscriptionPath(values: ConfigFormValues) {
  const { subUrl, dnsPolicy, convert, quic, level, regions, rate, filter } = values;
  const { nameserver, rules } = dnsPolicy;
  const subscription = subUrl.trim();
  if (!subscription) {
    return "";
  }

  const params = new URLSearchParams({
    sub: encodeSubscription(subscription),
    convert: String(convert),
    nameserver,
    rules,
    quic: String(quic),
    level,
  });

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
