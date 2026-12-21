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
  // AppShell reads this same query for the panel and bar color, so both change at once.
  // It is also the one Search and Dashboards read, narrowed to one Day, so every write
  // that already refreshes their totals (a Meal, a Food, the Restaurant Day value)
  // refreshes this one too. Empty for a Day with no Meals.
  const totals = useDayTotals(day, day);
  const total = totals.data?.[0];
  const [sheet, setSheet] = useState<Sheet>(null);

  const sorted = sortMeals(meals.data ?? []);
  const isEmpty = meals.isSuccess && sorted.length === 0;

  return (
    // At least a screen tall above the bar, so the Add buttons sit at the bottom even
    // on an empty Day.
    <main className="flex min-h-[calc(100dvh-var(--tab-bar-footprint))] flex-col">
      <Panel>
        <h1 className="sr-only">Meals on {day}</h1>
        <DayPager />
        {/* Holds the usual Day's height, so paging does not make the page jump while
            the next Day loads. */}
        <div className="flex min-h-24 flex-col justify-center">
          {total && (
            <DayTotalSummary
              total={total}
              categories={restaurantCategories(sorted)}
            />
          )}
          {/* Both, since a Meal just added is in the feed before the server has
              counted it in the total. */}
          {totals.isSuccess && !total && isEmpty && (
            <div className="flex flex-col items-center gap-2">
              <img src="/favicon.svg" alt="" className="size-14" />
              <p>No Meals on this Day.</p>
            </div>
          )}
        </div>
      </Panel>
      {/* The bottom padding is the gap between the Add buttons and the bar. */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-4 pb-(--tab-bar-gap)">
        {meals.error && <ProblemAlert error={meals.error} />}
        {/* One alert is enough when the server is unreachable for both. */}
        {totals.error && !meals.error && <ProblemAlert error={totals.error} />}
        {meals.isPending && <p className="text-faint">Loading...</p>}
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
