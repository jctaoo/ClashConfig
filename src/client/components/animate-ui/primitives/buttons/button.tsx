// See public/animate-ui.LICENSE.md for the Animate UI Button license.
"use client";

import { useReducedMotion, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";

import { Slot, type WithAsChild } from "../animate/slot";

type ButtonProps = WithAsChild<
  HTMLMotionProps<"button"> & {
    hoverScale?: number;
    tapScale?: number;
  }
>;

function Button({ hoverScale = 1.05, tapScale = 0.95, asChild = false, ...props }: ButtonProps) {
  const reduceMotion = useReducedMotion();
  const Component = asChild ? Slot : m.button;

  return (
    <Component
      whileTap={reduceMotion ? undefined : { scale: tapScale }}
      whileHover={reduceMotion || hoverScale === 1 ? undefined : { scale: hoverScale }}
      {...props}
    />
  );
}

export { Button, type ButtonProps };
