import type { Ref } from "react";
import { Link2 } from "lucide-react";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";

export function SubscriptionInputPanel({ inputRef }: { inputRef?: Ref<HTMLInputElement> }) {
  const subUrl = useConfigStore((state) => state.formValues.subUrl);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);

  return (
    <section aria-labelledby="subscription-title" className="workspace-panel subscription-panel p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="workspace-icon">
          <Link2 aria-hidden="true" />
        </span>
        <h2 id="subscription-title" className="text-lg font-semibold">
          原始订阅
        </h2>
      </div>
      <Label htmlFor="sub" className="mt-5 mb-2">
        订阅地址
      </Label>
      <Input
        ref={inputRef}
        id="sub"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="https://example.com/subscription"
        value={subUrl}
        onChange={(event) => updateFormValues({ subUrl: event.target.value })}
        className="h-12 rounded-xl border-primary/35 bg-background px-3.5"
      />
    </section>
  );
}
