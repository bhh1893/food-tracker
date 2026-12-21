import { addDays } from "../lib/day";
import type { DayTotal } from "../nutrition/totals";

export interface MealsSummary {
  days: number;
  restaurantDays: number;
  incompleteDays: number;
  // Over every logged Day, Restaurant Days at their flat value: that value is how a
  // Restaurant Day is meant to weigh on the trend (ADR 0023). Null with no Days.
  averageKcal: number | null;
}

export function summarizeMeals(totals: DayTotal[]): MealsSummary {
  const kcal = totals.reduce((sum, total) => sum + total.kcal, 0);
  return {
    days: totals.length,
    restaurantDays: totals.filter((total) => total.restaurant_day).length,
    incompleteDays: totals.filter((total) => total.incomplete).length,
    averageKcal: totals.length === 0 ? null : kcal / totals.length,
  };
}

// The Day an "all of history" chart starts on: its oldest point, or a week back
// when there is at most one, so a single point is not stretched across the axis.
export function historyStart(days: string[], today: string) {
  const oldest = days.toSorted().at(0);
  const weekAgo = addDays(today, -6);
  return oldest !== undefined && oldest < weekAgo ? oldest : weekAgo;
}
