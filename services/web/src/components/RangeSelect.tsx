import { RANGES, type RangeName } from "../lib/range";
import { fieldBoxClass, fieldClass, labelClass } from "./formStyles";

interface RangeSelectProps {
  value: RangeName;
  onChange: (range: RangeName) => void;
  // Sizes the label within its row, such as shrink-0 beside a search field.
  className?: string;
  // Beside a title, where the field's place says what it is: the label is still
  // read out, but not shown.
  hideLabel?: boolean;
}

// History's and Visuals' Range, labeled above like the fields beside it, so their
// boxes line up.
export function RangeSelect({
  value,
  onChange,
  className,
  hideLabel = false,
}: RangeSelectProps) {
  return (
    <label className={`${labelClass} ${className ?? ""}`}>
      <span className={hideLabel ? "sr-only" : undefined}>Range</span>
      {/* A native select: on a phone it opens the system's own picker. */}
      <select
        value={value}
        onChange={(event) => {
          const range = RANGES.find(({ id }) => id === event.target.value);
          if (range) {
            onChange(range.id);
          }
        }}
        className={
          hideLabel
            ? `${fieldBoxClass} w-full px-3 py-2 text-base`
            : `${fieldClass} px-2`
        }
      >
        {RANGES.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
