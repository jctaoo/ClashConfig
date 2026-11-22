import { Globe2, Shield, TriangleAlert, type LucideIcon } from "lucide-react";
import type { DNSPolicy } from "@/convert/dns-policy";

type GuideSteps = {
  usage: GuideStep<DNSPolicy["nameserver"]>;
  privacy: GuideStep;
  risk: GuideStep;
};

export type GuideStepId = keyof GuideSteps;

type GuideAction = { type: "next"; step: GuideStepId } | { type: "apply"; rules: DNSPolicy["rules"] };

export interface GuideOption<Value extends string = string> {
  value: Value;
  title: string;
  description: string;
  action: GuideAction;
}

interface GuideStep<Value extends string = string> {
  title: string;
  icon: LucideIcon;
  accent: "primary" | "warning";
  intro?: {
    text: string;
    notesByNameserver?: Partial<Record<DNSPolicy["nameserver"], string>>;
  };
  previousStep?: GuideStepId;
  unselectedAction: GuideAction["type"];
  options: readonly GuideOption<Value>[];
}

export const initialGuideStep: GuideStepId = "usage";

export const guideActionLabels: Record<GuideAction["type"], string> = {
  next: "继续",
  apply: "应用配置",
};

export const guideSteps: GuideSteps = {
  usage: {
    title: "常访问哪类网站？",
    icon: Globe2,
    accent: "primary",
    unselectedAction: "next",
    options: [
      {
        value: "direct",
        title: "国内网站",
        description: "默认选用国内 DNS。",
        action: { type: "next", step: "privacy" },
      },
      {
        value: "strict",
        title: "国外网站",
        description: "默认选用国际 DNS。",
        action: { type: "next", step: "privacy" },
      },
    ],
  },
  privacy: {
    title: "在意 DNS 泄露吗？",
    icon: Shield,
    accent: "primary",
    intro: { text: "即使访问走代理，DNS 服务商也可能看到你查询的域名。" },
    previousStep: "usage",
    unselectedAction: "next",
    options: [
      {
        value: "protect",
        title: "在意泄露",
        description: "先了解风险，再选择是否允许主动解析。",
        action: { type: "next", step: "risk" },
      },
      {
        value: "flexible",
        title: "优先分流",
        description: "允许主动解析，让更多国内网站有机会直连。",
        action: { type: "apply", rules: "always-resolve" },
      },
    ],
  },
  risk: {
    title: "允许主动解析吗？",
    icon: TriangleAlert,
    accent: "warning",
    intro: {
      text: "未命中规则的国外域名可能交给国内 DNS 解析。即使用加密 DNS，服务商仍能看到查询的域名。",
      notesByNameserver: {
        strict: "你选了国际 DNS，本站生成的 Stash 配置仍使用国内 DNS。",
      },
    },
    previousStep: "privacy",
    unselectedAction: "apply",
    options: [
      {
        value: "avoid",
        title: "跳过主动解析",
        description: "部分未分类的国内网站可能走代理。",
        action: { type: "apply", rules: "remote" },
      },
      {
        value: "allow",
        title: "允许主动解析",
        description: "查询目标 IP 来判断是否直连。",
        action: { type: "apply", rules: "always-resolve" },
      },
    ],
  },
};
