import { Globe2, Link2, Shield, TriangleAlert, type LucideIcon } from "lucide-react";
import type { DNSPolicy } from "@/convert/dns-policy";

/** 标识引导步骤，也是前进或返回时的跳转目标。 */
export type GuideStepId = "subscription" | "usage" | "privacy" | "risk";

/** 前往指定的引导步骤。 */
type GuideNextAction = { type: "next"; step: GuideStepId };

/** 表单提交时执行的动作，可以继续引导或应用选定的 DNS 分流规则。 */
type GuideAction = GuideNextAction | { type: "apply"; rules: DNSPolicy["rules"] };

/** 选择步骤中的一个选项，包含显示文案和选中后可提交的动作。 */
export interface GuideOption {
  value: string;
  title: string;
  description: string;
  action: GuideAction;
}

/** 各种步骤共用的显示内容。 */
interface GuideStepContent {
  title: string;
  icon: LucideIcon;
  accent: "primary" | "warning";
  intro?: {
    text: string;
    notesByNameserver?: Partial<Record<DNSPolicy["nameserver"], string>>;
  };
}

/** 展示输入框的步骤，提交时前往预设的下一步。 */
interface GuideStepInput extends GuideStepContent {
  kind: "input";
  action: GuideNextAction;
}

/** 展示选项的步骤，提交动作由选中的选项决定。 */
interface GuideStepChoice extends GuideStepContent {
  kind: "choice";
  /** 用于生成尚未选择时的提交按钮文案。 */
  unselectedAction?: GuideAction["type"];
  options: readonly GuideOption[];
}

/** 按表单形式区分输入步骤和选择步骤。 */
export type GuideStep = GuideStepInput | GuideStepChoice;

/** 获取输入步骤预设的提交动作。 */
export function getGuideStepAction<Step extends GuideStepInput>(step: Step): Step["action"];

/** 获取选择步骤中当前选项的提交动作。选项须来自该步骤。 */
export function getGuideStepAction<Step extends GuideStepChoice, Choice extends Step["options"][number]>(
  step: Step,
  choice: Choice,
): Choice["action"];
export function getGuideStepAction(
  ...args: [step: GuideStepInput] | [step: GuideStepChoice, choice: GuideOption]
): GuideAction {
  if (args.length === 1) {
    return args[0].action;
  }

  return args[1].action;
}

export const initialGuideStep: GuideStepId = "subscription";

export const guideActionLabels: Record<GuideAction["type"], string> = {
  next: "继续",
  apply: "应用配置",
};

const nameserverOptions = [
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
] as const satisfies readonly (GuideOption & { value: DNSPolicy["nameserver"] })[];

/** 根据网站类型步骤的选项值取得对应的 DNS 策略。 */
export function getSelectedNameserver(value: string | undefined): DNSPolicy["nameserver"] | undefined {
  return nameserverOptions.find((option) => option.value === value)?.value;
}

export const guideSteps = {
  subscription: {
    kind: "input",
    title: "填写订阅链接",
    icon: Link2,
    accent: "primary",
    intro: { text: "粘贴原始订阅链接，也可以稍后在首页填写。" },
    action: { type: "next", step: "usage" },
  },
  usage: {
    kind: "choice",
    title: "常访问哪类网站？",
    icon: Globe2,
    accent: "primary",
    options: nameserverOptions,
  },
  privacy: {
    kind: "choice",
    title: "在意 DNS 泄露吗？",
    icon: Shield,
    accent: "primary",
    intro: { text: "即使访问走代理，DNS 服务商也可能看到你查询的域名。" },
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
    kind: "choice",
    title: "允许主动解析吗？",
    icon: TriangleAlert,
    accent: "warning",
    intro: {
      text: "未命中规则的国外域名可能交给国内 DNS 解析。即使用加密 DNS，服务商仍能看到查询的域名。",
      notesByNameserver: {
        strict: "你选了国际 DNS，本站生成的 Stash 配置仍使用国内 DNS。",
      },
    },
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
} as const satisfies Record<GuideStepId, GuideStep>;

/** 校验 URL 中的步骤参数是否对应已配置的引导步骤。 */
export function isGuideStepId(step: string | undefined): step is GuideStepId {
  return step !== undefined && Object.hasOwn(guideSteps, step);
}

/** 沿当前选项对应的路径找到请求的步骤，或停在还需完成的步骤。 */
export function getReachableGuideStep(
  requestedStep: GuideStepId,
  selections: Partial<Record<GuideStepId, string>>,
): GuideStepId {
  let step = initialGuideStep;
  const visited = new Set<GuideStepId>();

  while (step !== requestedStep && !visited.has(step)) {
    visited.add(step);
    const currentStep: GuideStep = guideSteps[step];
    if (currentStep.kind === "input") {
      step = getGuideStepAction(currentStep).step;
      continue;
    }

    const selectedChoice = currentStep.options.find(({ value }) => value === selections[step]);
    if (!selectedChoice) {
      return step;
    }

    const action = getGuideStepAction(currentStep, selectedChoice);
    if (action.type === "apply") {
      return step;
    }

    step = action.step;
  }

  return step;
}
