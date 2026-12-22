import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router";

import { BigNumber } from "../components/BigNumber";
import { RangeSelect } from "../components/RangeSelect";
import { summarizeMeals } from "../dashboards/stats";
import { parseRange, rangeStart, toRangeParams } from "../lib/range";
import { useToday } from "../lib/useToday";
import { useDayTotals } from "../nutrition/queries";
import { formatWhole, type DayTotal } from "../nutrition/totals";
import { Panel } from "../shell/Panel";
import { loadDashboard } from "./loadDashboard";

// React.lazy calls loadDashboard on the first render of <Dashboard>, and suspends
// until the chunk arrives. The frame above it renders at once.
const Dashboard = lazy(loadDashboard);

// ADR 0044's Visuals tab: a panel that leads with the average calories per Day (ADR
// 0048), then ADR 0024's chart and tiles. The Range lives in the URL, in the param
// History reads too, so an old /dashboards link opens the same chart here.
export function VisualsScreen() {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const range = parseRange(params);
  const from = rangeStart(range, today);
  // Read here, not in the chart chunk: the panel needs the average, and the request
  // goes out while the chunk is still on its way instead of after it.
  const totals = useDayTotals(from, today);

  return (
    <main>
      {/* Pinned like History's frame (ADR 0033). No Back link: Visuals is the tab's
          root, and the bar leaves it. */}
      <Panel
        title="Visuals"
        aside={
          <RangeSelect
            value={range}
            onChange={(next) => {
              // Replace, not push: the phone's Back should leave Visuals, not undo
              // each tap.
              setParams(toRangeParams(next), { replace: true });
            }}
            className="w-32 shrink-0"
            hideLabel
          />
        }
        pinned
      >
        <Average totals={totals.data} />
      </Panel>

      <div className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <Suspense
          fallback={
            <p role="status" className="text-faint">
              Loading...
            </p>
          }
        >
          <Dashboard
            totals={totals.data}
            error={totals.error}
            from={from}
            to={today}
          />
        </Suspense>
      </div>
    </main>
  );
}

// The average over the Range's logged Days. Every line is drawn in every state, with
// a dash or a blank where a value is missing, so the panel never changes height and
// the page under it never jumps when the numbers arrive (layout shift).
function Average({ totals }: { totals: DayTotal[] | undefined }) {
  const summary = totals && summarizeMeals(totals);
  const average = summary?.averageKcal ?? null;
  return (
    <section aria-label="Average per Day">
      <BigNumber
        value={average === null ? "–" : formatWhole(average)}
        unit="cal"
      />
      <p className="font-semibold">
        {summary === undefined
          ? "\u00a0"
          : `average per Day, over ${String(summary.days)} ${summary.days === 1 ? "day" : "days"}`}
      </p>
    </section>
  );
}
