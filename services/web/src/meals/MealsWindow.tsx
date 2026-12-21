import { useState } from "react";

import { DayPager } from "../components/DayPager";
import { MainButton } from "../components/MainButton";
import { ProblemAlert } from "../components/ProblemAlert";
import { useViewedDay } from "../lib/useViewedDay";
import { DayTotalSummary } from "../nutrition/DayTotalSummary";
import { useDayTotals } from "../nutrition/queries";
import { MealCard } from "./MealCard";
import { Panel } from "../shell/Panel";
import { categoriesOf } from "../catalog/restaurantCategory";
import { sortMeals, type Meal } from "./meals";
import { MealSheet } from "./MealSheet";
import { useDayMeals } from "./queries";

// Null sheet: closed. `saved` null: adding a new Meal of `kind`.
type Sheet = { saved: Meal } | { saved: null; kind: Meal["kind"] } | null;

// The Categories of the Day's Restaurants (ADR 0041), for the Day total's badges.
const restaurantCategories = (meals: readonly Meal[]) =>
  categoriesOf(
    meals.flatMap((meal) =>
      meal.kind === "restaurant" ? meal.restaurants : [],
    ),
  );

export function MealsWindow() {
  const { day } = useViewedDay();
  const meals = useDayMeals(day);
  // The same query Search and Dashboards read, narrowed to one Day, so every write
  // that already refreshes their totals (a Meal, a Food, the Restaurant Day value)
  // refreshes this one too. Empty for a Day with no Meals.
  const totals = useDayTotals(day, day);
  const total = totals.data?.[0];
  const [sheet, setSheet] = useState<Sheet>(null);

  const sorted = sortMeals(meals.data ?? []);

  return (
    // At least a screen tall above the bar, so the Add buttons sit at the bottom even
    // on an empty Day.
    <main className="flex min-h-[calc(100dvh-var(--tab-bar-footprint))] flex-col">
      <Panel
        title={
          <>
            Nibble{" "}
            {/* Decoration, so the empty alt keeps the heading's name "Nibble Jiggle". */}
            <img src="/favicon.svg" alt="" className="inline size-8" /> Jiggle
          </>
        }
      />
      {/* The bottom padding is the gap between the Add buttons and the bar. */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-4 pb-(--tab-bar-gap)">
        <h2 className="sr-only">Meals on {day}</h2>
        <DayPager />
        {total && (
          <DayTotalSummary
            total={total}
            categories={restaurantCategories(sorted)}
          />
        )}
        {meals.error && <ProblemAlert error={meals.error} />}
        {/* One alert is enough when the server is unreachable for both. */}
        {totals.error && !meals.error && <ProblemAlert error={totals.error} />}
        {meals.isPending && <p className="text-faint">Loading...</p>}
        {meals.isSuccess && sorted.length === 0 && (
          <p className="text-faint">No Meals on this Day.</p>
        )}
        {sorted.map((meal) => (
          <MealCard
            key={meal.id}
            meal={meal}
            onEdit={() => {
              setSheet({ saved: meal });
            }}
          />
        ))}

        {/* Sticky just above the bar, and last in the page, so when scrolled to the end
            it rests below the last card instead of covering it. One button per kind,
            so the sheet needs no Foods | Restaurant switch. The labels stay short to
            fit side by side; the sheet's title names the Day. */}
        <div className="sticky bottom-[calc(var(--tab-bar-footprint)+var(--tab-bar-gap))] mt-auto grid grid-cols-2 gap-3">
          <MainButton
            tone="food"
            large
            onPress={() => {
              setSheet({ saved: null, kind: "foods" });
            }}
          >
            Add Food
          </MainButton>
          <MainButton
            tone="restaurant"
            large
            onPress={() => {
              setSheet({ saved: null, kind: "restaurant" });
            }}
          >
            Add Restaurant
          </MainButton>
        </div>
      </div>

      {sheet && (
        <MealSheet
          {...sheet}
          day={day}
          onClose={() => {
            setSheet(null);
          }}
        />
      )}
    </main>
  );
}
