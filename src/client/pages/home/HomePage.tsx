import { useLocation, useNavigate } from "react-router-dom";
import { RiskBackground } from "@/client/components/RiskBackground";
import { setupGuidePath } from "@/client/lib/setup-guide";
import { selectShowDnsPrivacyRisk, selectShowQuicPrivacyRisk, useConfigStore } from "@/client/stores/config-store";
import { ConfigForm } from "./ConfigForm";
import { HomePageHeading } from "./HomePageHeading";
import { SubscriptionImportPanel } from "./SubscriptionImportPanel";
import { SubscriptionInputPanel } from "./SubscriptionInputPanel";
import "./home-page.css";

export type HomeFocusTarget = "subscription" | "guide-button";

function focusControl(control: HTMLElement | null) {
  control?.focus();
}

export function HomePage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const focus: HomeFocusTarget | undefined = state?.focus;
  const showRisk = useConfigStore((state) => selectShowDnsPrivacyRisk(state) || selectShowQuicPrivacyRisk(state));

  return (
    <>
      <RiskBackground visible={showRisk} animate />
      <div className="grid min-w-0 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto_1fr]">
        <HomePageHeading
          className="mb-2 lg:col-span-2"
          onOpenGuide={() => navigate(setupGuidePath)}
          guideButtonRef={focus === "guide-button" ? focusControl : undefined}
        />
        <SubscriptionInputPanel inputRef={focus === "subscription" ? focusControl : undefined} />
        <div className="min-w-0 lg:sticky lg:top-21 lg:col-start-2 lg:row-span-2 lg:row-start-2">
          <SubscriptionImportPanel />
        </div>
        <div className="mt-2 min-w-0">
          <ConfigForm />
        </div>
      </div>
    </>
  );
}
