import { parseDay } from "../lib/day";

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });

// A Recent Days title, "Monday (11/16/26)" (ADR 0033); DayBlock adds the colon.
// History's own: Home's Day pager keeps formatDay. The digits come straight from
// the Day's text; only the weekday needs a calendar.
// The two parts of a Recent Days title: "Monday" and "11/16/26".
export function dayTitleParts(day: string) {
  const [year = "", month = "", dayOfMonth = ""] = day.split("-");
  return {
    weekday: WEEKDAY.format(parseDay(day)),
    date: `${month}/${dayOfMonth}/${year.slice(-2)}`,
  };
}

export function formatDayTitle(day: string) {
  const { weekday, date } = dayTitleParts(day);
  return `${weekday} (${date})`;
}
