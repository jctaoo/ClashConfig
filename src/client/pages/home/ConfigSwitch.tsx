import SquishSwitch, { type SquishSwitchProps } from "@/client/components/SquishSwitch";

export function ConfigSwitch({
  disabled,
  ...props
}: Pick<SquishSwitchProps, "id" | "checked" | "disabled" | "onChange" | "ariaLabel" | "aria-describedby">) {
  return (
    <SquishSwitch
      {...props}
      disabled={disabled}
      className="shrink-0"
      width={44}
      height={24}
      radius={12}
      speed={76}
      stretch={11}
      colorDuration={150}
      hoverScale={1}
      trackColor="var(--input)"
      trackOnColor={disabled ? "var(--input)" : "var(--primary)"}
      thumbColor="var(--card)"
      thumbOnColor={disabled ? "var(--muted-foreground)" : "var(--primary-foreground)"}
    />
  );
}
