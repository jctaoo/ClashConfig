import { useState, type ReactNode, type Ref } from "react";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { parseSubscriptionAddress } from "@/client/lib/subscription-link";
import { useConfigStore } from "@/client/stores/config-store";

export function SubscriptionInputPanel({
  inputRef,
  importAction,
}: {
  inputRef?: Ref<HTMLInputElement>;
  importAction?: ReactNode;
}) {
  const subUrl = useConfigStore((state) => state.formValues.subUrl);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const [validationRevealed, setValidationRevealed] = useState(() => subUrl.trim() !== "");
  const showAddressError = validationRevealed && parseSubscriptionAddress(subUrl).status === "invalid";

  return (
    <div className="min-w-0">
      <Label htmlFor="sub" className="mb-2 leading-5 font-bold text-muted-foreground">
        原始订阅地址
      </Label>
      <div className="grid gap-y-4 sm:gap-y-5 md:max-lg:grid-cols-[minmax(0,1fr)_auto] md:max-lg:gap-x-3">
        <div className="min-w-0">
          <Input
            ref={inputRef}
            id="sub"
            variant="filled"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://example.com/subscription"
            value={subUrl}
            onChange={(event) => updateFormValues({ subUrl: event.target.value })}
            onBlur={() => setValidationRevealed(true)}
            onPaste={() => setValidationRevealed(true)}
            aria-invalid={showAddressError || undefined}
            aria-describedby={showAddressError ? "sub-error" : undefined}
            className="h-11 rounded-lg border-border bg-card shadow-xs dark:bg-card"
          />
          {showAddressError && (
            <p id="sub-error" className="mt-2 text-sm leading-relaxed text-destructive">
              请粘贴完整的订阅地址。
            </p>
          )}
        </div>
        {importAction}
      </div>
    </div>
  );
}
