import { Button, type ButtonProps } from "react-aria-components";

import type { Tone } from "./tones";

// Profile's button is the brown every other control uses, so "profile" is also the
// tone of a button that is not about Food or Restaurants.
const FILLS: Record<Tone, string> = {
  food: "bg-food-button",
  restaurant: "bg-restaurant-button",
  profile: "bg-action",
};

interface MainButtonProps extends Omit<ButtonProps, "className"> {
  tone?: Tone;
  // A page's own action, such as Add Food, rather than one inside a form.
  large?: boolean;
  // Where the button sits, such as sticky. Its look is not the caller's.
  className?: string;
}

// The filled button for the main action of a screen or sheet (ADR 0048). Quiet and
// red buttons are not this one.
export function MainButton({
  tone = "profile",
  large = false,
  className = "",
  ...props
}: MainButtonProps) {
  return (
    <Button
      {...props}
      className={`rounded-full font-display font-semibold text-on-fill data-disabled:bg-disabled data-pressed:brightness-90 ${
        large ? "px-2 py-4 text-lg" : "px-5 py-3 text-base"
      } ${FILLS[tone]} ${className}`}
    />
  );
}
