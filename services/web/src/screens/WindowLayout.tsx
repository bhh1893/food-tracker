import { Outlet } from "react-router";

// The Home tab's frame (ADR 0031): the app's name above the Meals window.
export function WindowLayout() {
  return (
    // Fills the screen above the bar, so the Add button can sit at the bottom even on
    // an empty Day. The bottom padding is the gap between that button and the bar.
    <div className="mx-auto flex min-h-[calc(100dvh-var(--tab-bar-footprint))] max-w-md flex-col gap-4 px-4 pt-4 pb-(--tab-bar-gap)">
      <header>
        <h1 className="text-center text-xl font-semibold text-action-ink">
          Nibble{" "}
          {/* Decoration, so the empty alt keeps the heading's name "Nibble Jiggle". */}
          <img src="/favicon.svg" alt="" className="inline size-8" /> Jiggle
        </h1>
      </header>
      <Outlet />
    </div>
  );
}
