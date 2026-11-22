import { z } from "zod";
import { dnsNameserverOptions, dnsRuleOptions } from "../../convert/dns-policy";

export const setupGuidePath = "/setup-guide";

export const guideCompletionSchema = z.object({
  completed: z.literal(true),
  dnsPolicy: z
    .object({
      nameserver: z.enum(dnsNameserverOptions),
      rules: z.enum(dnsRuleOptions),
    })
    .optional()
    .catch(undefined),
});
