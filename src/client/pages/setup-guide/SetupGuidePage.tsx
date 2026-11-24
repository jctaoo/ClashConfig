import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import PixelCard from "@/client/components/PixelCard";
import { RiskBackground } from "@/client/components/RiskBackground";
import StarBorder from "@/client/components/StarBorder";
import { TechnicalGrid } from "@/client/components/TechnicalGrid";
import { Button } from "@/client/components/ui/button";
import { useCanvasThemeColors } from "@/client/lib/canvas-theme-colors";
import { useConfigStore } from "@/client/stores/config-store";
import { useSetupGuideStore } from "@/client/stores/setup-guide-store";
import type { HomeFocusTarget } from "../home/HomePage";
import {
  guideActionLabels,
  guideSteps,
  initialGuideStep,
  type GuideOption,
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
  const firstVisit = useSetupGuideStore((state) => state.completion === null);
  const completeGuide = useConfigStore((state) => state.completeGuide);
  const themeColors = useCanvasThemeColors();
  const [step, setStep] = useState<GuideStepId>(initialGuideStep);
  const [backwards, setBackwards] = useState(false);
  const [selections, setSelections] = useState<Partial<Record<GuideStepId, string>>>({});
  const questionRef = useRef<HTMLHeadingElement>(null);

  const { title, icon: StepIcon, accent, intro, previousStep, unselectedAction, options } = guideSteps[step];
  const selectedValue = selections[step];
  const action = options.find(({ value }) => value === selectedValue)?.action;
  const nameserver = guideSteps.usage.options.find(({ value }) => value === selections.usage)?.value;
  const nameserverNote = nameserver && intro?.notesByNameserver?.[nameserver];
  const warning = accent === "warning";
  const effectColor = themeColors?.[accent];
  const effectForeground = themeColors?.[`${accent}Foreground`];

  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  function goToStep(target: GuideStepId, direction: "back" | "forward") {
    setBackwards(direction === "back");
    setStep(target);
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

  function goForward() {
    if (!action) {
      return;
    }

    if (action.type === "next") {
      goToStep(action.step, "forward");
      return;
    }

    if (!nameserver) {
      return;
    }

    completeGuide({ nameserver, rules: action.rules });
    returnHome("subscription");
    toast.success("已应用引导设置");
  }

  return (
    <main
      className="setup-guide relative isolate grid min-h-dvh w-full place-items-center px-5 py-8 text-center sm:px-8 sm:py-12"
      aria-labelledby="guide-question"
      data-risk={warning}
    >
      <RiskBackground visible={warning} />
      <TechnicalGrid className="h-[52dvh]" warning={warning} />
      <div className="w-full max-w-3xl">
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
          <GuideChoices
            step={step}
            options={options}
            selected={selectedValue}
            onSelect={selectOption}
            color={effectColor}
          />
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
            onClick={goForward}
          >
            {guideActionLabels[action?.type ?? unselectedAction]}
            <ArrowRight className="size-4" aria-hidden="true" />
          </StarBorder>
          <div className="flex flex-wrap justify-center gap-1">
            {previousStep && (
              <Button variant="ghost" className="h-11 rounded-full" onClick={() => goToStep(previousStep, "back")}>
                <ArrowLeft aria-hidden="true" />
                上一步
              </Button>
            )}
            <Button variant="ghost" className="h-11 rounded-full" onClick={exitGuide}>
              {firstVisit ? "跳过引导" : "返回主页"}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
