import { useLocation, useNavigate } from "react-router-dom";
import { setupGuidePath } from "@/client/lib/setup-guide";
import { ConfigForm } from "./ConfigForm";

export type HomeFocusTarget = "subscription" | "guide-button";

function focusControl(control: HTMLElement | null) {
  control?.focus();
}

export function HomePage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const focus: HomeFocusTarget | undefined = state?.focus;

  return (
    <ConfigForm
      onOpenGuide={() => navigate(setupGuidePath)}
      guideButtonRef={focus === "guide-button" ? focusControl : undefined}
      subscriptionRef={focus === "subscription" ? focusControl : undefined}
    />
  );
}
