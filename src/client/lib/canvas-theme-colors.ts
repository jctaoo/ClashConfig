import { formatHex, modeHsl, modeOklch, modeRgb, useMode as registerColorMode } from "culori/fn";
import { useEffect, useState } from "react";

// Register the theme's color formats without loading Culori's full set of color spaces.
registerColorMode(modeRgb);
registerColorMode(modeHsl);
registerColorMode(modeOklch);

function readThemeColors(root: HTMLElement) {
  const styles = getComputedStyle(root);

  function toHex(token: string) {
    return formatHex(styles.getPropertyValue(token).trim());
  }

  return {
    chart2: toHex("--chart-2"),
    primary: toHex("--primary"),
    primaryForeground: toHex("--primary-foreground"),
    ring: toHex("--ring"),
    warning: toHex("--warning"),
    warningForeground: toHex("--warning-foreground"),
  };
}

/** Supplies resolved theme colors to canvas effects when the page's theme changes. */
export function useCanvasThemeColors() {
  const [colors, setColors] = useState<ReturnType<typeof readThemeColors>>();

  useEffect(() => {
    const root = document.documentElement;
    const updateColors = () => {
      setColors(readThemeColors(root));
    };

    // Read after next-themes applies the root class so the computed CSS tokens match the page.
    const observer = new MutationObserver(updateColors);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    updateColors();
    return () => observer.disconnect();
  }, []);

  return colors;
}
