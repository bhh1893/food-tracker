import { ToggleButton, ToggleButtonGroup } from "react-aria-components";

import { usePanelTone } from "../shell/usePanelTone";
import type { PanelTone } from "./tones";

const SELECTED: Record<PanelTone, string> = {
  food: "data-selected:bg-food-button",
  restaurant: "data-selected:bg-restaurant-button",
  profile: "data-selected:bg-action",
  unknown: "data-selected:bg-action",
};

interface SegmentsProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  // A small inline switch, such as a chart's chart | table, instead of a full row.
  compact?: boolean;
}

// A full-width segmented control where exactly one segment is on. React Aria's
// ToggleButtonGroup gives each segment a pressed state a screen reader announces, and
// arrow keys move between them.
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  compact = false,
}: SegmentsProps<T>) {
  const tone = usePanelTone();
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const picked = options.find(({ id }) => keys.has(id));
        if (picked) {
          onChange(picked.id);
        }
      }}
      className={
        compact
          ? "inline-flex gap-0.5 rounded-full bg-inset p-0.5"
          : "flex gap-1 rounded-full bg-inset p-1"
      }
    >
      {options.map((option) => (
        <ToggleButton
          key={option.id}
          id={option.id}
          className={`${
            compact
              ? "rounded-full px-4 py-1.5 font-display text-base font-semibold"
              : "flex-1 rounded-full px-1 py-2 text-base whitespace-nowrap"
          } text-on-inset data-selected:text-on-fill ${SELECTED[tone]}`}
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
