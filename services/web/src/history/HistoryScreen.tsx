import { useSearchParams } from "react-router";

import { CategoryChips } from "../catalog/CategoryChips";
import { useToday } from "../lib/useToday";
import { RangeSelect } from "../components/RangeSelect";
import { rangeStart } from "../lib/range";
import { MealDays } from "./MealDays";
import { MealFilter } from "./MealFilter";
import {
  parseHistory,
  toHistoryParams,
  type HistoryQuery,
} from "./historyQuery";

// ADR 0033's History frame: the search field with the Range beside it, the Category
// chips, then Recent Days. The Dashboard has its own tab, Visuals (ADR 0044). Every
// choice lives in the URL, so this screen holds no state of its own.
export function HistoryScreen() {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const query = parseHistory(params);
  const from = rangeStart(query.range, today);

  // Replace, not push: the phone's Back should leave History, not undo each tap.
  function update(change: Partial<HistoryQuery>) {
    setParams(toHistoryParams({ ...query, ...change }), { replace: true });
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 pb-4">
      {/* Pinned down to the filters while the Days scroll under it (ADR 0033),
          like a Catalog page: sticky, so the page keeps one scroll and the phone's
          own gestures (tap the status bar to go to the top). It owns the page's
          top padding, so nothing shows above it once stuck, and an opaque
          background hides the rows passing under. z-10 stays under the tab bar
          (z-40) and sheets (z-50). */}
      <div className="sticky top-0 z-10 flex flex-col gap-4 border-b border-edge bg-page pt-4 pb-4">
        {/* No Back link: History is the tab's root, and the bar leaves it. */}
        <h1 className="text-center text-xl font-semibold text-action-ink">
          History
        </h1>

        {/* The search field takes three quarters of the row, the Range the last
            quarter. Both have a label above, so their boxes line up. */}
        <div className="flex gap-2">
          <div className="min-w-0 basis-3/4">
            <MealFilter
              value={query.q}
              onCommit={(q) => {
                update({ q });
              }}
            />
          </div>
          <RangeSelect
            value={query.range}
            onChange={(range) => {
              update({ range });
            }}
            className="basis-1/4"
          />
        </div>

        {/* Only Days with a Restaurant of one Category (ADR 0041). A group, so a
            screen reader hears what the chips choose. */}
        <div
          role="group"
          aria-label="Restaurant Category"
          className="flex flex-wrap gap-2"
        >
          <CategoryChips
            value={query.category}
            onChange={(category) => {
              update({ category });
            }}
          />
        </div>
      </div>

      {/* Keyed on the Range and the filters, so each new list starts with every Day
          closed, like a first visit. */}
      <MealDays
        key={`${from ?? "all"} ${query.q} ${query.category ?? ""}`}
        from={from}
        to={today}
        q={query.q}
        category={query.category}
      />
    </main>
  );
}
