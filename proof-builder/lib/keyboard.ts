import type { KeyboardEvent } from "react";

/**
 * Props that make a clickable card behave like a button for keyboard and screen-reader users:
 * focusable, announced as a button, and activated by Enter or Space as well as by click.
 * `pressed` reports a selected state; `disabled` removes it from the tab order and ignores input.
 */
export function buttonLikeProps(onActivate: () => void, options: { pressed?: boolean; disabled?: boolean } = {}) {
  const { pressed, disabled = false } = options;
  return {
    role: "button" as const,
    tabIndex: disabled ? -1 : 0,
    "aria-disabled": disabled || undefined,
    "aria-pressed": pressed,
    onClick: () => { if (!disabled) onActivate(); },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (disabled || event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onActivate();
      }
    },
  };
}
