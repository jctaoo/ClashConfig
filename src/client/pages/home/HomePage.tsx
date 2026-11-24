import { useLocation, useNavigate } from "react-router-dom";
import { RiskBackground } from "@/client/components/RiskBackground";
import { setupGuidePath } from "@/client/lib/setup-guide";
import { selectShowDnsPrivacyRisk, selectShowQuicPrivacyRisk, useConfigStore } from "@/client/stores/config-store";
import { ConfigForm } from "./ConfigForm";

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
      <ConfigForm
        onOpenGuide={() => navigate(setupGuidePath)}
        guideButtonRef={focus === "guide-button" ? focusControl : undefined}
        subscriptionRef={focus === "subscription" ? focusControl : undefined}
      />
    </>
  );
}
