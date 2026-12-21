import { createContext, useContext, useState } from "react";
import { useLocation } from "react-router";

import type { PanelTone } from "../components/tones";
import { useViewedDay } from "../lib/useViewedDay";
import { useDayTotals } from "../nutrition/queries";
import { tabOf } from "./tabs";

// Set by AppShell, read by each screen's Panel.
export const PanelToneContext = createContext<PanelTone>("unknown");

// The color of the screen on show. AppShell works it out once and the panel, the bar
// and the phone's status bar all use that answer, so they cannot disagree (ADR 0048).
export function usePanelTone(): PanelTone {
  return useContext(PanelToneContext);
}

// Works the color out. For AppShell only: it remembers the last answer, and two
// copies of that memory could differ.
//
// Home is pink on a Restaurant Day. The Day's total comes from the query cache under
// the same key Home's numbers use, so the two share one request and one answer.
// Until it arrives, Home keeps the color it last had, so paging changes color once,
// straight to the right one. On a cold start there is none to keep, and it has no
// color rather than a guess.
export function useResolvedPanelTone(): PanelTone {
  const tab = tabOf(useLocation().pathname);
  const onHome = tab === "home";
  const { day } = useViewedDay();
  const totals = useDayTotals(day, day, onHome);
  const [lastHomeTone, setLastHomeTone] = useState<PanelTone>("unknown");

  if (!onHome) {
    // Brown, "everything else", also covers a path no tab owns.
    return tab === null || tab === "profile" ? "profile" : "food";
  }

  let homeTone = lastHomeTone;
  if (totals.data !== undefined) {
    // An empty Day has no total, and is green.
    homeTone = totals.data[0]?.restaurant_day ? "restaurant" : "food";
  } else if (totals.isError) {
    // No answer is coming, so stop waiting: pink would claim a Restaurant Day.
    homeTone = "food";
  }
  // Set while rendering, as AppShell does for its tab memory.
  if (homeTone !== lastHomeTone) {
    setLastHomeTone(homeTone);
  }
  return homeTone;
}
