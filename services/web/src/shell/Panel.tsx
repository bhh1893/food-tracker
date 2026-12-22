import type { ReactNode } from "react";

import { panelTone } from "../components/tones";
import { usePanelTone } from "./usePanelTone";

interface PanelProps {
  // The page's h1. Left out by a screen that brings its own.
  title?: ReactNode;
  // Beside the title, at its right: the logo, or a control such as the Range.
  aside?: ReactNode;
  // Stays on top while the page scrolls under it, for a screen whose filters must
  // stay in reach. Sticky, so the page keeps one scroll and the phone's own gestures.
  pinned?: boolean;
  children?: ReactNode;
}

// The color area that opens every screen (ADR 0048): edge to edge, with its contents
// in the same column as the page below. It must be a direct child of a full-width
// element, or its color stops at the column. z-10 stays under the tab bar (z-40) and
// sheets (z-50).
export function Panel({ title, aside, pinned = false, children }: PanelProps) {
  const tone = usePanelTone();
  return (
    <header
      className={`rounded-b-4xl ${panelTone[tone]} ${pinned ? "sticky top-0 z-10" : ""}`}
    >
      {/* The inset keeps the title below the phone's status bar where the page is
          drawn under it; elsewhere it is 0. */}
      <div className="mx-auto flex max-w-md flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-5">
        {title !== undefined && (
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 font-display text-4xl leading-tight font-semibold wrap-break-word">
              {title}
            </h1>
            {aside}
          </div>
        )}
        {children}
      </div>
    </header>
  );
}
