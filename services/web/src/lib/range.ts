import { addDays } from "./day";

// The Range, which History and Visuals both offer and keep in the URL as `range`
// (ADR 0044). Each tab has its own copy in its own URL, so the bar's tab memory
// (ADR 0031) returns each to where it was left, and the two never change each other.

export type RangeName = "7d" | "30d" | "60d" | "90d" | "1y" | "all";

export const RANGES = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "60d", label: "60 days" },
  { id: "90d", label: "90 days" },
  { id: "1y", label: "1 year" },
  { id: "all", label: "All" },
] as const satisfies readonly { id: RangeName; label: string }[];

const RANGE_DAYS: Record<Exclude<RangeName, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "60d": 60,
  "90d": 90,
  "1y": 365,
};

const DEFAULT_RANGE = "30d";

// The first Day of a range that ends today, both ends included: "30 days" is today
// and the 29 Days before it. Null for all of history, which has no fixed start.
export function rangeStart(range: RangeName, today: string) {
  return range === "all" ? null : addDays(today, 1 - RANGE_DAYS[range]);
}

// Never throws: a hand-edited or stale URL falls back to the default.
export function parseRange(params: URLSearchParams): RangeName {
  return (
    RANGES.find(({ id }) => id === params.get("range"))?.id ?? DEFAULT_RANGE
  );
}

// Starts a fresh query, so params the screens no longer read (ADR 0047) are dropped
// on the next change. The default is left out, so the plain screen has no query.
export function toRangeParams(range: RangeName) {
  const params = new URLSearchParams();
  if (range !== DEFAULT_RANGE) {
    params.set("range", range);
  }
  return params;
}
