import { ProblemAlert } from "../components/ProblemAlert";
import { formatKcal, formatMacros, type DayTotal } from "../nutrition/totals";
import { StatTiles } from "./StatTiles";
import { historyStart, summarizeMeals } from "./stats";
import { TrendChart } from "./TrendChart";

interface ChartsProps {
  totals: DayTotal[];
  // Null means all of history.
  from: string | null;
  to: string;
}

interface MealsDashboardProps extends Omit<ChartsProps, "totals"> {
  // The screen's GET /days read: undefined until it answers.
  totals: DayTotal[] | undefined;
  error: unknown;
}

// Calories per Day (ADR 0024). A Restaurant Day is a pink point on the line at the
// User's flat value (ADR 0033). An Incomplete Day is a ring: it under-reports. The
// flat value is set on Profile (ADR 0032).
//
// The Day Totals come from the screen, whose panel shows their average before this
// file has loaded, so the panel and the chart always show the same answer.
//
// The entry of its own chunk: Visuals imports this file with import() on its first
// visit, so the chart library loads then and not with the app (ADR 0044). Nothing
// outside this folder may import it statically, or the chart library would join the
// main bundle again.
export default function MealsDashboard({
  totals,
  error,
  from,
  to,
}: MealsDashboardProps) {
  return (
    <>
      {error != null && <ProblemAlert error={error} />}
      {totals === undefined && error == null && (
        <p role="status" className="text-faint">
          Loading...
        </p>
      )}
      {totals?.length === 0 && (
        <p className="text-faint">No Meals in this range.</p>
      )}
      {totals !== undefined && totals.length > 0 && (
        <Charts totals={totals} from={from} to={to} />
      )}
    </>
  );
}

function Charts({ totals, from, to }: ChartsProps) {
  const summary = summarizeMeals(totals);
  const start =
    from ??
    historyStart(
      totals.map((total) => total.day),
      to,
    );
  return (
    <>
      <TrendChart
        title="Calories per Day"
        from={start}
        to={to}
        formatValue={formatKcal}
        // Every Restaurant Day, whatever its Categories (ADR 0041): "ate out"
        // is now one of them.
        accentLabel="restaurant"
        hollowLabel="incomplete"
        // The API answers newest first; a chart reads oldest first.
        points={totals.toReversed().map((total) => ({
          day: total.day,
          value: total.kcal,
          accent: total.restaurant_day,
          hollow: total.incomplete,
          detail: formatMacros(total) ?? undefined,
        }))}
      />
      <StatTiles
        stats={[
          {
            label: "restaurant Days",
            value: String(summary.restaurantDays),
            color: "bg-restaurant-block text-on-restaurant",
          },
          {
            // Tan, "read with care": these Days pull the average down.
            label: "incomplete Days",
            value: String(summary.incompleteDays),
            color: "bg-warn-soft text-warn-ink",
          },
        ]}
      />
    </>
  );
}
