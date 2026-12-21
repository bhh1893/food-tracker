import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router";

import { RangeSelect } from "../components/RangeSelect";
import { parseRange, rangeStart, toRangeParams } from "../lib/range";
import { useToday } from "../lib/useToday";
import { loadDashboard } from "./loadDashboard";

// React.lazy calls loadDashboard on the first render of <Dashboard>, and suspends
// until the chunk arrives. The frame above it renders at once.
const Dashboard = lazy(loadDashboard);

// ADR 0044's Visuals tab: ADR 0024's tiles and charts, framed like History, with the
// Range pinned on top. The Range lives in the URL, in the param History reads too,
// so an old /dashboards link opens the same chart here.
export function VisualsScreen() {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const range = parseRange(params);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 pb-4">
      {/* Pinned like History's frame (ADR 0033): sticky, so the page keeps one
          scroll, with an opaque background that hides the charts passing under.
          z-10 stays under the tab bar (z-40) and sheets (z-50). */}
      <div className="sticky top-0 z-10 flex flex-col gap-4 border-b border-edge bg-page pt-4 pb-4">
        {/* No Back link: Visuals is the tab's root, and the bar leaves it. */}
        <h1 className="text-center text-xl font-semibold text-action-ink">
          Visuals
        </h1>

        <RangeSelect
          value={range}
          onChange={(next) => {
            // Replace, not push: the phone's Back should leave Visuals, not undo
            // each tap.
            setParams(toRangeParams(next), { replace: true });
          }}
        />
      </div>

      <Suspense
        fallback={
          <p role="status" className="text-faint">
            Loading...
          </p>
        }
      >
        <Dashboard from={rangeStart(range, today)} to={today} />
      </Suspense>
    </main>
  );
}
