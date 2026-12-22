---
status: accepted
---

# Visual design "bold and soft": color panels, one big number, and a bar that matches the header

`web` gets a new look with the same features. Each screen opens with a full-width color panel holding its most important content, the bottom bar repeats that panel's color, and Meals and Days become soft color blocks. ADR 0035's color meanings stay. The old look gave nearly everything the same size, border and text color, so the Day's total did not stand out. The owner chose it on 2026-12-20 from phone-sized mockups of three directions, then of each screen. It amends ADR 0008, 0024, 0031, 0032, 0033, 0035, 0042 and 0044.

## Shape

### Color

| Role | Fill | Text on it | Contrast |
| --- | --- | --- | --- |
| Page | `#fdfcfa` (was cream `#f6efe9`) | `#54443c` | 9.0:1 |
| Food panel and bar | `#c0c9b4` | `#3b442b` | 6.0:1 |
| Food block | `#e6ebde` | `#3b442b` | 8.5:1 |
| Food button | `#454f34` | `#ffffff` | 8.7:1 |
| Restaurant panel and bar | `#eed9d4` | `#5f3839` | 7.4:1 |
| Restaurant block | `#f6e4e0` | `#5f3839` | 8.1:1 |
| Restaurant button | `#7d4a4b` | `#ffffff` | 7.1:1 |
| Profile panel, bar and button | `#8b6a5b` | `#ffffff` | 4.9:1 |
| Profile block | `#f3ece2` | `#4e4030` | 8.5:1 |

- **Same meanings as ADR 0035:** green is Food, pink is Restaurant, brown is everything else, tan is "read with care", red is Delete, Sign out and errors.
- **Chart marks change** to a `#5a8038` line and `#c25a78` Restaurant points (4.5:1 and 4.1:1 on the page). The two are close for some color-blind readers, so the line, the filled point and the hollow Incomplete ring keep their different shapes, and the legend and table stay.
- **Still tokens in one block of `index.css`,** named by role. No component holds a hex value.

### Type

- **Fredoka** for titles, numbers and buttons; **Nunito** for everything else.
- **Served by us, not Google Fonts:** WOFF2 files built into `/assets/`, so opening the app tells no third party and the fonts get the year-long cache. `font-display: swap` shows text in a system font until they load.

### Panel and bar

- **The panel** runs to the screen's edges with large rounded bottom corners. The bar mirrors it: full width, rounded top corners, filled icons with labels, and a dark pill behind the active icon (white on brown). It replaces the floating pill.
- **The bar always matches the panel.** Green on Home, History and Visuals, pink on Home for a Restaurant Day, brown on Profile and its Catalog pages.
- **The app's name leaves Home.** The logo stays on History and on an empty Day.

### Screens

The mockups for each screen are in [docs/design](../design/README.md).

- **Home:** the panel holds the Day, the pager, the calories as the largest thing on screen, and the macros. A past Day adds **Go to Today**. A Restaurant Day says "Cheat day" and names its Categories instead of a number. An Incomplete Day keeps its tan link and explanation.
- **Meals are blocks,** green for Foods and pink for Restaurants. A Food Meal shows its calories, which the API already returns as the Meal's `total`. When that total is Incomplete it shows no number, since a partial one would read as the whole. Meal Photos (ADR 0042) sit inside the block.
- **Add Food and Add Restaurant carry equal weight,** both dark, as ADR 0035 intended.
- **History:** the panel holds the filter, Range and Category chips, still pinned. Each Day is its own block, **pink only for a Restaurant Day** and green otherwise, which ends ADR 0035's exception that made every row pink. Opening a Day works as before.
- **Visuals:** the panel leads with the average calories per Day and holds the Range. The chart follows, then tiles for restaurant and incomplete Days.
- **Profile and Catalogs** use the same panel and blocks in brown.

### Sheets

- **Sheets open from the bottom edge** at full width, with a green or pink title band for Food or Restaurant. This reverses ADR 0008's centered sheets: it gives a long Meal more room and puts Save near the thumb.
- **The keyboard is the known risk.** ADR 0008 centered the sheets because a bottom sheet rode up on the keyboard's edge. The sheet must stay inside the visual viewport, with Save and the focused field visible. Test it on the owner's phone with the keyboard open before merging. If it fails, sheets stay centered in the new style.

## Considered Options

- **Quiet and native:** a white page, system font and thin dividers. Not chosen: the calmest and densest, but it could be any app.
- **Dark kitchen:** a dark brown theme. Not chosen: hard to read in sunlight.
- **One dark dock for the Add buttons and tabs.** Not chosen: its color never changes, but it is heavy on every screen.
- **Icon-only tabs with the active one named.** Not chosen: three of four tabs would lose their label.
- **A bar that stays green on a Restaurant Day.** Not chosen: steadier when paging Days, but it breaks the one rule the bar follows.
- **A green Profile.** Not chosen: green would stop meaning Food.

## Consequences

- **Order:** starts after ADR 0047's `web` step, so no Exercise screen is restyled. It ships as small PRs: tokens and fonts, then the panel and bar, then one screen at a time, then sheets. The app looks mixed until the last one.
- The bar changes color when paging between Food and Restaurant Days.
- Two font families add to the first load. Keep only the weights in use.
- `theme-color` and the manifest repeat colors by hand (ADR 0035) and change with the tokens.
- The logo still shows a dumbbell, which ADR 0047 leaves without a meaning. Replacing it is a separate decision.
