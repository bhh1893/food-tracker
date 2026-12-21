import {
  parseCategory,
  type RestaurantCategory,
} from "../catalog/restaurantCategory";
import { parseRange, toRangeParams, type RangeName } from "../lib/range";

// What the History screen shows, all of it in the URL (ADR 0033): a reload, the
// Back button and the bar's tab memory (ADR 0031) all return to the same view. Any
// other param, such as one from a screen since removed (ADR 0044, ADR 0047), is
// ignored.
export interface HistoryQuery {
  range: RangeName;
  // The name filter (`q`), already trimmed. Empty when there is none.
  q: string;
  // The Category chip (`category`), or null for none (ADR 0041).
  category: RestaurantCategory | null;
}

// Never throws: a hand-edited or stale URL falls back to defaults field by field.
export function parseHistory(params: URLSearchParams): HistoryQuery {
  return {
    range: parseRange(params),
    q: params.get("q")?.trim() ?? "",
    category: parseCategory(params.get("category")),
  };
}

// Writes only what the reader would not infer, so the plain screen is /history.
export function toHistoryParams(query: HistoryQuery) {
  const params = toRangeParams(query.range);
  if (query.q !== "") {
    params.set("q", query.q);
  }
  if (query.category !== null) {
    params.set("category", query.category);
  }
  return params;
}

// What an old Search URL (`/history/search`, `/search`) means on History (ADR
// 0033). A picked Food becomes the filter by its name. Everything else, Search's
// ranges included, has no match here and falls to the defaults.
export function fromOldSearch(params: URLSearchParams): HistoryQuery {
  const query = parseHistory(new URLSearchParams());
  const name = params.get("name")?.trim() ?? "";
  return params.get("what") === "food" && params.has("id")
    ? { ...query, q: name }
    : query;
}
