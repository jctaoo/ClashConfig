import { z } from "zod";
import { dnsNameserverOptions, dnsRuleOptions } from "../convert/dns-policy";
import { LandingProxiesSchema } from "../landingProxies";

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

// v1 的日志级别编号独立于表单的选项展示顺序。
export const logLevels = ["warning", "info", "error", "debug", "silent"] as const;

export const SubscriptionParamsSchema = z.object({
  sub: z
    .string()
    .trim()
    .refine((value) => parseSubscriptionAddress(value).status === "valid"),
  convert: z.boolean(),
  nameserver: z.enum(dnsNameserverOptions),
  rules: z.enum(dnsRuleOptions),
  quic: z.boolean(),
  level: z.enum(logLevels),
  regions: z.string().optional(),
  rate: z.number().int().positive().optional(),
  filter: z.string().optional(),
  landing: LandingProxiesSchema,
});

export type SubscriptionParams = z.infer<typeof SubscriptionParamsSchema>;
