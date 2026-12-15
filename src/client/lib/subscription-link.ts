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
    filter: convert ? filter.trim() || undefined : undefined,
    landing: convert ? landingProxies : [],
  });
  if (!result.success) {
    return "";
  }

  return `/sub?p=${await encodeSubscription(result.data)}`;
}
