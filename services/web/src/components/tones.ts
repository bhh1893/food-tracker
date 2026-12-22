// What a color says (ADR 0048): green is Food, pink is Restaurant, brown is Profile
// and everything else. A screen picks a tone and never a color. The class names are
// written out in full because Tailwind finds them by reading the source as text: one
// built from parts, such as `bg-${tone}-panel`, would get no CSS.
export type Tone = "food" | "restaurant" | "profile";

// "unknown" is Home before its first Day has loaded: the page's own color, since
// green or pink would each be a guess.
export type PanelTone = Tone | "unknown";

// The color area that opens a screen, and the bottom bar that matches it.
export const panelTone: Record<PanelTone, string> = {
  food: "bg-food-panel text-on-food",
  restaurant: "bg-restaurant-panel text-on-restaurant",
  profile: "bg-profile-panel text-on-fill",
  unknown: "bg-page text-ink",
};

// A soft color block in the page: a Meal, a Day, a Profile section. It owns color,
// corners and padding, never what goes inside it. Classes rather than a component,
// because each block is a different element: an article, a list item, a form.
// A dark button on the panel: the Panel's own button color.
export const buttonFill: Record<PanelTone, string> = {
  food: "bg-food-button",
  restaurant: "bg-restaurant-button",
  profile: "bg-action",
  unknown: "bg-action",
};

const block = "rounded-3xl p-4";
export const blockClass: Record<Tone, string> = {
  food: `${block} bg-food-block text-on-food`,
  restaurant: `${block} bg-restaurant-block text-on-restaurant`,
  profile: `${block} bg-profile-block text-on-profile`,
};
