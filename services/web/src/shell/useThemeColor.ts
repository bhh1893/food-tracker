import { useEffect } from "react";

import type { PanelTone } from "../components/tones";

// Colors the phone's status bar like the panel. The browser reads it from a <meta>
// tag, which cannot hold a CSS variable, so this copies the token's value into the
// tag index.html ships.
export function useThemeColor(tone: PanelTone) {
  useEffect(() => {
    // Not known yet: keep the color already there until the real one arrives.
    if (tone === "unknown") {
      return;
    }
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue(`--color-${tone}-panel`)
      .trim();
    // Empty until the stylesheet has loaded: keep the color index.html set.
    if (color !== "") {
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", color);
    }
  }, [tone]);
}
