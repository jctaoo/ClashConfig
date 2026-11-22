import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import type { DNSPolicy } from "../../convert/dns-policy";
import { guideCompletionSchema } from "../lib/setup-guide";

const persistedGuideSchema = z.object({ completion: guideCompletionSchema.nullable() });
type PersistedGuide = z.infer<typeof persistedGuideSchema>;

interface SetupGuideState extends PersistedGuide {
  saveCompletion: (dnsPolicy?: DNSPolicy) => void;
}

const guideStorage = createJSONStorage<PersistedGuide>(() => {
  const storage = localStorage;

  return {
    getItem: (name) => storage.getItem(name),
    removeItem: (name) => storage.removeItem(name),
    setItem(name, value) {
      try {
        storage.setItem(name, value);
      } catch (error) {
        if (!(error instanceof DOMException) || !["QuotaExceededError", "SecurityError"].includes(error.name)) {
          throw error;
        }

        // Guide completion still works in memory when the browser rejects a write.
      }
    },
  };
});

export const useSetupGuideStore = create<SetupGuideState>()(
  persist(
    (set) => ({
      completion: null,
      saveCompletion: (dnsPolicy) => {
        set({ completion: { completed: true, dnsPolicy } });
      },
    }),
    {
      name: "clashconfig:setup-guide",
      storage: guideStorage,
      partialize: ({ completion }) => ({ completion }),
      merge: (persistedState, currentState) => {
        const result = persistedGuideSchema.safeParse(persistedState);
        return result.success ? { ...currentState, ...result.data } : currentState;
      },
    },
  ),
);
