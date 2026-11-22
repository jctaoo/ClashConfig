import { create } from "zustand";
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
  filter: string;
}

interface ConfigState {
  formValues: ConfigFormValues;
  updateFormValues: (changes: Partial<ConfigFormValues>) => void;
  completeGuide: (dnsPolicy?: DNSPolicy) => void;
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
      filter: "",
    },
    updateFormValues: (changes) => {
      set((state) => ({ formValues: { ...state.formValues, ...changes } }));
    },
    completeGuide: (dnsPolicy) => {
      if (dnsPolicy) {
        get().updateFormValues({ dnsPolicy });
      }

      useSetupGuideStore.getState().saveCompletion(dnsPolicy);
    },
  };
});
