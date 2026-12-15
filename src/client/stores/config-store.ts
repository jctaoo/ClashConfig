import { create } from "zustand";
import type { LandingProxy } from "../../landingProxies";
import { defaultDnsPolicy, type DNSPolicy } from "../../convert/dns-policy";
import { useSetupGuideStore } from "./setup-guide-store";

export interface ConfigFormValues {
  subUrl: string;
  dnsPolicy: DNSPolicy;
  convert: boolean;
  quic: boolean;
  level: string;
  regions: string;
  rate: string;
  excludeInfoNodes: boolean;
  filter: string;
  landingProxies: LandingProxy[];
}

interface ConfigState {
  formValues: ConfigFormValues;
  ignoreRiskHighlight: boolean;
  updateFormValues: (changes: Partial<ConfigFormValues>) => void;
  setIgnoreRiskHighlight: (ignore: boolean) => void;
  completeGuide: (dnsPolicy?: DNSPolicy) => void;
}

/** 判断是否应提示按 IP 分流时主动解析域名带来的 DNS 隐私风险。 */
export function selectShowDnsPrivacyRisk({ formValues, ignoreRiskHighlight }: ConfigState) {
  return !ignoreRiskHighlight && formValues.convert && formValues.dnsPolicy.rules === "always-resolve";
}

/** 判断是否应提示使用国内 DNS 时，QUIC 连接可能触发本地 DNS 查询。 */
export function selectShowQuicPrivacyRisk({ formValues, ignoreRiskHighlight }: ConfigState) {
  return !ignoreRiskHighlight && formValues.convert && formValues.dnsPolicy.nameserver === "direct" && !formValues.quic;
}

export const useConfigStore = create<ConfigState>()((set, get) => {
  const { completion } = useSetupGuideStore.getState();

  return {
    formValues: {
      subUrl: "",
      dnsPolicy: completion?.dnsPolicy ?? defaultDnsPolicy,
      convert: true,
      quic: true,
      level: "warning",
      regions: "",
      rate: "",
      excludeInfoNodes: true,
      filter: "",
      landingProxies: [],
    },
    ignoreRiskHighlight: false,
    updateFormValues: (changes) => {
      set((state) => ({ formValues: { ...state.formValues, ...changes } }));
    },
    setIgnoreRiskHighlight: (ignoreRiskHighlight) => set({ ignoreRiskHighlight }),
    completeGuide: (dnsPolicy) => {
      if (dnsPolicy) {
        get().updateFormValues({ dnsPolicy });
      }

      useSetupGuideStore.getState().saveCompletion(dnsPolicy);
    },
  };
});
