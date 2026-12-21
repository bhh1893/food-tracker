import { useLocation } from "react-router";

import type { Tone } from "../components/tones";
import { tabOf } from "./tabs";

// The color of the screen on show. The panel, the bar and the phone's status bar all
// ask here, so they cannot disagree (ADR 0048). Brown, "everything else", also covers
// a path no tab owns.
export function usePanelTone(): Tone {
  const tab = tabOf(useLocation().pathname);
  return tab === null || tab === "profile" ? "profile" : "food";
}
