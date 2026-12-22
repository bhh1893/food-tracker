// The box a field is drawn in, for a field built from several parts, such as a search
// with an icon. It sets its own text color, since a panel's may be white.
export const fieldBoxClass =
  "rounded-3xl border border-field bg-card font-normal text-ink";
export const fieldClass = `w-full min-w-0 ${fieldBoxClass} p-3 text-base`;
// A filter chip: white on a panel, dark once selected. The same on a green and a
// brown panel, so it sets both of its colors.
export const chipClass =
  "rounded-full bg-inset px-4 py-2 text-base font-semibold text-on-inset data-selected:bg-ink data-selected:text-on-fill";
export const categoryChipClass =
  "rounded-full bg-restaurant-panel px-4 py-2 text-base font-semibold text-on-restaurant data-selected:bg-restaurant-ink data-selected:text-on-fill";
// No color: a label takes the text color of the panel, block or sheet it is on.
export const labelClass = "flex min-w-0 flex-col gap-1 text-sm font-semibold";
