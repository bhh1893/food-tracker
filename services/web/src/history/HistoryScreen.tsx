import { useSearchParams } from "react-router";

import { CategoryChips } from "../catalog/CategoryChips";
import { useToday } from "../lib/useToday";
import { RangeSelect } from "../components/RangeSelect";
import { rangeStart } from "../lib/range";
import { Panel } from "../shell/Panel";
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
    <main>
      {/* Pinned down to the filters while the Days scroll under it (ADR 0033). No
          Back link: History is the tab's root, and the bar leaves it. */}
      <Panel
        title={
          <>
            {/* Decoration, so the empty alt keeps the heading's name "History". */}
            <img src="/favicon.svg" alt="" className="inline size-7" /> History
          </>
        }
        pinned
      >
        {/* The Range is as wide as its longest option, so none is cut off, and the
            search field takes the rest. Both have a label above, so their boxes
            line up. */}
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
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
            className="shrink-0"
          />
        </div>

        {/* Only Days with a Restaurant of one Category (ADR 0041). A group, so a
            screen reader hears what the chips choose. One row that scrolls sideways
            on a narrow phone: a second row would make the pinned panel taller, and
            with the keyboard open that leaves no room for a Day. The negative
            margins let the row run to the panel's edges and keep its overflow from
            clipping a chip's focus ring. */}
        <div
          role="group"
          aria-label="Restaurant Category"
          className="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] *:shrink-0"
        >
          <CategoryChips
            value={query.category}
            onChange={(category) => {
              update({ category });
            }}
          />
        </div>
      </Panel>

      <div className="mx-auto max-w-md p-4">
        {/* Keyed on the Range and the filters, so each new list starts with every Day
            closed, like a first visit. */}
        <MealDays
          key={`${from ?? "all"} ${query.q} ${query.category ?? ""}`}
          from={from}
          to={today}
          q={query.q}
          category={query.category}
        />
      </div>
    </main>
  );
}
