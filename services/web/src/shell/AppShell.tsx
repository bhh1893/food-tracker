import { useState, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";

import { panelTone, type PanelTone } from "../components/tones";
import { TABS, tabOf, type Tab } from "./tabs";
import { PanelToneContext, useResolvedPanelTone } from "./usePanelTone";
import { useThemeColor } from "./useThemeColor";

// The pill behind the active tab's icon: dark on green and pink, and white on brown,
// where a dark one would hardly show.
const PILLS: Record<PanelTone, string> = {
  food: "bg-food-button text-on-fill",
  restaurant: "bg-restaurant-button text-on-fill",
  profile: "bg-card text-action",
  unknown: "bg-action text-on-fill",
};

// Solid shapes. "evenodd" turns a shape drawn inside another into a hole.
const ICONS: Record<Tab, ReactNode> = {
  // A clock: what already happened.
  history: (
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM11 6.5h2v5l3.4 2.3-1.1 1.6L11 12.6Z"
    />
  ),
  // A house: where the app opens, and where today is logged.
  home: (
    <path d="M11.3 2.6a1 1 0 0 1 1.4 0l8.6 7.6a1.5 1.5 0 0 1 .5 1.1V20a2 2 0 0 1-2 2H15v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V22H4.2a2 2 0 0 1-2-2v-8.7a1.5 1.5 0 0 1 .5-1.1Z" />
  ),
  // Three bars of a chart: how it is going.
  visuals: (
    <>
      <rect x="3" y="12" width="5" height="9" rx="2" />
      <rect x="9.5" y="3" width="5" height="18" rx="2" />
      <rect x="16" y="8" width="5" height="13" rx="2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="7.5" r="5" />
      <path d="M2.5 22a9.5 8 0 0 1 19 0Z" />
    </>
  ),
};

type Memory = Record<Tab, string>;

const ROOTS = Object.fromEntries(
  TABS.map(({ id, root }) => [id, root]),
) as Memory;

// Every screen of an approved User renders inside this frame (ADR 0031), Not Found
// included. The Pending screen replaces the whole route tree, so it never gets here.
export function AppShell() {
  const { pathname, search } = useLocation();
  const here = `${pathname}${search}`;
  const active = tabOf(pathname);
  const tone = useResolvedPanelTone();
  useThemeColor(tone);

  // Each tab's last place, so leaving Home on a past Day and coming back returns to
  // it. React state, not storage: a fresh launch opens every tab at its root.
  const [memory, setMemory] = useState<Memory>(ROOTS);
  // Set while rendering, React's pattern for state that follows the URL: an effect
  // would commit once with the old value and then render again. The guard stops
  // the loop.
  if (active !== null && memory[active] !== here) {
    setMemory({ ...memory, [active]: here });
  }

  return (
    // At least one screen tall, so on a short page the bar still sits at the bottom.
    <div className="flex min-h-dvh flex-col">
      {/* Where the page is drawn under the phone's status bar, this keeps the panel's
          color there even after the panel has scrolled away. No height elsewhere. */}
      <div
        aria-hidden="true"
        className={`fixed inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] ${panelTone[tone]}`}
      />
      {/* A block, not a flex item, so each screen lays itself out as before. */}
      <div className="flex-1">
        <PanelToneContext value={tone}>
          <Outlet />
        </PanelToneContext>
      </div>
      {/* Sticky, not fixed: it keeps its place in the page, so the end of the page
          scrolls clear of it with no padding that guesses its height. The padding
          below the tabs holds them clear of the home indicator, in the bar's color.
          z-40 sits under Sheet's z-50, so sheets and dialogs cover the bar. */}
      <nav
        aria-label="Tabs"
        className={`sticky bottom-0 z-40 rounded-t-4xl pb-(--tab-bar-lift) ${panelTone[tone]}`}
      >
        <div className="mx-auto grid h-(--tab-bar-height) max-w-md grid-cols-4 px-2 pt-2">
          {TABS.map(({ id, label, root }) => {
            const isActive = id === active;
            return (
              <Link
                key={id}
                // Tapping the tab you are on resets it to its root.
                to={isActive ? root : memory[id]}
                aria-current={isActive ? "page" : undefined}
                className="flex flex-col items-center justify-center gap-0.5 font-display text-sm font-semibold"
              >
                <span
                  className={`flex h-9 w-15 items-center justify-center rounded-full ${isActive ? PILLS[tone] : ""}`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-6.5"
                    fill="currentColor"
                  >
                    {ICONS[id]}
                  </svg>
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
