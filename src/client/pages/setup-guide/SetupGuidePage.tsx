import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import GradientASCII from "@/client/components/GradientASCII";
import PixelCard from "@/client/components/PixelCard";
import { RiskBackground } from "@/client/components/RiskBackground";
import StarBorder from "@/client/components/StarBorder";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { useCanvasThemeColors } from "@/client/lib/canvas-theme-colors";
import { useConfigStore } from "@/client/stores/config-store";
import { useSetupGuideStore } from "@/client/stores/setup-guide-store";
import type { HomeFocusTarget } from "../home/HomePage";
import {
  getGuideStepAction,
  getReachableGuideStep,
  getSelectedNameserver,
  guideActionLabels,
  guideSteps,
  initialGuideStep,
  isGuideStepId,
  type GuideOption,
  type GuideStep,
  type GuideStepId,
} from "./setup-guide-steps";
import "./setup-guide-page.css";

function GuideChoices({
  step,
  options,
  selected,
  onSelect,
  color,
}: {
  step: GuideStepId;
  options: readonly GuideOption[];
  selected: string | undefined;
  onSelect: (value: string) => void;
  color: string | undefined;
}) {
  return (
    <fieldset
      aria-labelledby="guide-question"
      className="mx-auto mt-6 grid min-w-0 max-w-xl gap-3 sm:mt-8 sm:grid-cols-2"
    >
      {options.map(({ value, title, description }) => (
        <PixelCard
          key={value}
          className="guide-choice relative isolate overflow-hidden rounded-[var(--pixel-card-radius)] border"
          colors={color ?? "transparent"}
          radius={16}
          gap={8}
          pixelSize={2}
          speed={0}
          spotlight={0}
          glow={0}
          opacity={0.58}
          revealDuration={230}
          clickPulse={false}
          intro={false}
          noFocus
          unstyled
        >
          <label className="relative z-1 flex h-full min-h-24 cursor-pointer flex-col gap-1.5 px-8 py-4 sm:gap-2 sm:py-5">
            <input
              type="radio"
              name={`guide-${step}`}
              value={value}
              checked={selected === value}
              onChange={() => onSelect(value)}
              aria-labelledby={`guide-${value}-title`}
              aria-describedby={`guide-${value}-description`}
              className="sr-only"
            />
            <span id={`guide-${value}-title`} className="text-base leading-snug font-semibold sm:text-lg">
              {title}
            </span>
            <span
              id={`guide-${value}-description`}
              className="text-sm leading-relaxed text-muted-foreground sm:text-base"
            >
              {description}
            </span>
            <span
              className="guide-choice-indicator absolute top-3.5 right-3.5 grid size-5 place-items-center rounded-full border border-muted-foreground/45"
              aria-hidden="true"
            >
              <Check className="size-3" />
            </span>
          </label>
        </PixelCard>
      ))}
    </fieldset>
  );
}

export function SetupGuidePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationState: unknown = useLocation().state;
  const firstVisit = useSetupGuideStore((state) => state.completion === null);
  const completeGuide = useConfigStore((state) => state.completeGuide);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const { resolvedTheme } = useTheme();
  const themeColors = useCanvasThemeColors();
  const [backwards, setBackwards] = useState(false);
  const [subscriptionUrl, setSubscriptionUrl] = useState(() => useConfigStore.getState().formValues.subUrl);
  const [selections, setSelections] = useState<Partial<Record<GuideStepId, string>>>({});
  const questionRef = useRef<HTMLHeadingElement>(null);

  const stepParam = searchParams.get("step") ?? undefined;
  const requestedStep = isGuideStepId(stepParam) ? stepParam : initialGuideStep;
  const step = getReachableGuideStep(requestedStep, selections);
  const needsRedirect = step !== stepParam;
  const currentStep: GuideStep = guideSteps[step];
  const { title, icon: StepIcon, accent, intro } = currentStep;
  const choiceStep = currentStep.kind === "choice" ? currentStep : undefined;
  const selectedValue = selections[step];
  const selectedChoice = choiceStep?.options.find(({ value }) => value === selectedValue);
  const action =
    currentStep.kind === "input"
      ? getGuideStepAction(currentStep)
      : selectedChoice && getGuideStepAction(currentStep, selectedChoice);
  const actionLabel = guideActionLabels[action?.type ?? choiceStep?.unselectedAction ?? "next"];
  const nameserver = getSelectedNameserver(selections.usage);
  const nameserverNote = nameserver && intro?.notesByNameserver?.[nameserver];
  const warning = accent === "warning";
  const effectColor = themeColors?.[accent];
  const effectForeground = themeColors?.[`${accent}Foreground`];

  useEffect(() => {
    if (needsRedirect) {
      return;
    }

    questionRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [needsRedirect, step]);

  function getStepSearchParams(target: GuideStepId) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("step", target);
    return nextParams;
  }

  function goBack() {
    setBackwards(true);
    if (
      typeof navigationState === "object" &&
      navigationState !== null &&
      "fromGuide" in navigationState &&
      navigationState.fromGuide === true
    ) {
      navigate(-1);
      return;
    }

    setSearchParams(getStepSearchParams(initialGuideStep), { replace: true });
  }

  function selectOption(value: string) {
    setSelections((current) => ({ ...current, [step]: value }));
  }

  function returnHome(focus: HomeFocusTarget) {
    navigate("/", { replace: true, state: { focus } });
  }

  function exitGuide() {
    if (firstVisit) {
      completeGuide();
      returnHome("subscription");
      return;
    }

    returnHome("guide-button");
  }

  function goForward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) {
      return;
    }

    if (action.type === "next") {
      setBackwards(false);
      setSearchParams(getStepSearchParams(action.step), { state: { fromGuide: true } });
      return;
    }

    if (!nameserver) {
      return;
    }

    updateFormValues({ subUrl: subscriptionUrl.trim() });
    completeGuide({ nameserver, rules: action.rules });
    returnHome("subscription");
    toast.success("已应用引导设置");
  }

  if (needsRedirect) {
    return <Navigate to={`?${getStepSearchParams(step)}`} replace />;
  }

  return (
    <main
      className="setup-guide relative isolate grid min-h-dvh w-full place-items-center px-5 py-8 text-center sm:px-8 sm:py-12"
      aria-labelledby="guide-question"
      data-risk={warning}
    >
      <RiskBackground visible={warning} />
      <div className="guide-background pointer-events-none absolute inset-x-0 top-0 -z-10 h-[52dvh]" aria-hidden="true">
        {effectColor && themeColors?.chart2 && (
          <GradientASCII
            colors={warning ? [effectColor, themeColors.primary ?? effectColor] : [effectColor, themeColors.chart2]}
            cellSize={14}
            gradientOpacity={0.16}
            glyphOpacity={0.45}
            glow={0.1}
            flicker={0}
            speed={0.2}
            clickEffect="none"
            intro={false}
            lightMode={resolvedTheme === "light"}
            dpr={1}
          />
        )}
      </div>
      <form className="w-full max-w-3xl" onSubmit={goForward}>
        <div className="guide-step" key={step} data-backwards={backwards}>
          <div className="guide-emblem mx-auto mb-5 grid size-12 place-items-center rounded-full border sm:mb-6 sm:size-14">
            <StepIcon className="size-6 sm:size-7" aria-hidden="true" />
          </div>
          <h1 ref={questionRef} id="guide-question" tabIndex={-1} className="guide-question">
            {title}
          </h1>
          {intro && (
            <div className="guide-intro space-y-2">
              <p>{intro.text}</p>
              {nameserverNote && <p className="text-sm sm:text-base">{nameserverNote}</p>}
            </div>
          )}
          {choiceStep ? (
            <GuideChoices
              step={step}
              options={choiceStep.options}
              selected={selectedValue}
              onSelect={selectOption}
              color={effectColor}
            />
          ) : (
            <Input
              type="url"
              variant="filled"
              aria-label="订阅链接"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://example.com/subscription"
              value={subscriptionUrl}
              onChange={(event) => setSubscriptionUrl(event.target.value)}
              className="mx-auto mt-6 h-12 max-w-xl rounded-xl px-3.5 sm:mt-8"
            />
          )}
        </div>

        <div className="mt-6 flex flex-col items-center gap-2 sm:mt-8">
          <StarBorder
            key={step}
            className="guide-action h-12 w-full max-w-52 text-base enabled:hover:[background:var(--guide-accent-hover)] disabled:pointer-events-none"
            radius={12}
            thickness={1.25}
            glow={0.35}
            color={effectForeground}
            trailColor={effectColor}
            backgroundColor="var(--guide-accent)"
            textColor="var(--guide-accent-foreground)"
            borderColor="var(--guide-accent)"
            clickPulse={false}
            idleAnimation={false}
            disabled={!action}
            type="submit"
          >
            {actionLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
          </StarBorder>
          <div className="flex flex-wrap justify-center gap-1">
            {step !== initialGuideStep && (
              <Button type="button" variant="ghost" className="h-11 rounded-full" onClick={goBack}>
                <ArrowLeft aria-hidden="true" />
                上一步
              </Button>
            )}
            <Button type="button" variant="ghost" className="h-11 rounded-full" onClick={exitGuide}>
              {firstVisit ? "跳过引导" : "返回主页"}
            </Button>
          </div>
        </div>
      </form>
    </main>
  );
}
