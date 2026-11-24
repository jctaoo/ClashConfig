import { useLocation, useNavigate } from "react-router-dom";
import { RiskBackground } from "@/client/components/RiskBackground";
import { setupGuidePath } from "@/client/lib/setup-guide";
import { selectShowDnsPrivacyRisk, selectShowQuicPrivacyRisk, useConfigStore } from "@/client/stores/config-store";
import { ConfigForm } from "./ConfigForm";
import { HomePageHeading } from "./HomePageHeading";
import { SubscriptionImport } from "./SubscriptionImport";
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
    <main className="mx-auto grid w-full max-w-6xl min-w-0 items-start gap-4 pt-7 pb-12 sm:gap-5 sm:px-8 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto_1fr] lg:pt-12">
      <RiskBackground visible={showRisk} animate />
      <div className="grid min-w-0 gap-4 px-4 sm:contents">
        <HomePageHeading
          className="mb-2 lg:col-span-2"
          onOpenGuide={() => navigate(setupGuidePath)}
          guideButtonRef={focus === "guide-button" ? focusControl : undefined}
        />
        <SubscriptionImport inputRef={focus === "subscription" ? focusControl : undefined} />
      </div>
      <div className="mt-2 min-w-0">
        <ConfigForm />
      </div>
    </main>
  );
}
