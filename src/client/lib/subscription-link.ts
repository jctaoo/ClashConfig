import type { ConfigFormValues } from "@/client/stores/config-store";
import {
  encodeSubscription,
  maxPayloadBytes,
  maxSubscriptionUrlBytes,
  SubscriptionTooLargeError,
} from "../../subscription/codec";
import { SubscriptionParamsSchema } from "../../subscription/params";

export { parseSubscriptionAddress } from "../../subscription/params";

const compatibilityWarningBytes = 8000;

// 转换端会将节点名转为小写，并将冒号、日期分隔符等标点替换为空格。
const infoNodePatterns = [
  /^剩余流量(?:$| *(?:\d|不限|无限|已用完))/,
  /^(?:距离)?(?:下次)?(?:流量)?重置(?:时间|日期|还有)? *(?:\d|每月)/,
  /^(?:套餐到期(?:时间|日期)?|到期时间|到期日期) *(?:\d|长期有效|永久|永不)/,
  /^官网(?:地址)? +https? /,
];
const infoNodeFilter = infoNodePatterns.map((pattern) => pattern.source).join("|");

function buildNodeFilter(customFilter: string, excludeInfoNodes: boolean) {
  const custom = customFilter.trim();
  if (!excludeInfoNodes) {
    return custom || undefined;
  }

  return custom ? infoNodeFilter + "|" + custom : infoNodeFilter;
}

/** 按包含域名的最终链接长度判断客户端兼容性。 */
export function checkSubscriptionLink(link: string) {
  const bytes = new TextEncoder().encode(link).length;
  if (bytes > maxSubscriptionUrlBytes) {
    return { link: "", bytes, warning: "订阅链接超过 16 KB，请减少配置或使用 Token。" };
  }

  const warning = bytes > compatibilityWarningBytes ? "部分客户端可能无法导入长链接，建议使用 Token。" : "";
  return { link, bytes, warning };
}

/** 生成网页导入链接，表单无效时不提供可复制的地址。 */
export async function buildSubscriptionLink(values: ConfigFormValues, origin: string) {
  try {
    const path = await buildSubscriptionPath(values);
    return checkSubscriptionLink(path ? origin + path : "");
  } catch (error) {
    if (error instanceof SubscriptionTooLargeError) {
      return { link: "", bytes: 0, warning: `配置超过 ${maxPayloadBytes / 1024} KB，请减少配置或使用 Token。` };
    }
    throw error;
  }
}

/** 将有效表单编码为 /sub 路径。关闭优化时跳过未启用字段的校验。 */
export async function buildSubscriptionPath(values: ConfigFormValues) {
  const { subUrl, convert, dnsPolicy, quic, level, regions, rate, filter, landingProxies } = values;
  const result = SubscriptionParamsSchema.safeParse({
    sub: subUrl,
    convert,
    ...dnsPolicy,
    quic,
    level,
    regions: convert ? regions.trim() || undefined : undefined,
    rate: convert && rate.trim() ? Number(rate) : undefined,
    filter: convert ? buildNodeFilter(filter, values.excludeInfoNodes) : undefined,
    landing: convert ? landingProxies : [],
  });
  if (!result.success) {
    return "";
  }

  return `/sub?p=${await encodeSubscription(result.data)}`;
}
