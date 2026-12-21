import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router";

import { RangeSelect } from "../components/RangeSelect";
import { parseRange, rangeStart, toRangeParams } from "../lib/range";
import { useToday } from "../lib/useToday";
import { Panel } from "../shell/Panel";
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
    <main>
      {/* Pinned like History's frame (ADR 0033). No Back link: Visuals is the tab's
          root, and the bar leaves it. */}
      <Panel title="Visuals" pinned>
        <RangeSelect
          value={range}
          onChange={(next) => {
            // Replace, not push: the phone's Back should leave Visuals, not undo
            // each tap.
            setParams(toRangeParams(next), { replace: true });
          }}
        />
      </Panel>

      <div className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <Suspense
          fallback={
            <p role="status" className="text-faint">
              Loading...
            </p>
          }
        >
          <Dashboard from={rangeStart(range, today)} to={today} />
        </Suspense>
      </div>
    </main>
  );
}
