import { describe, expect, it } from "vitest";

import type { DayTotal } from "../nutrition/totals";
import { historyStart, summarizeMeals } from "./stats";

describe("summarizeMeals", () => {
  const total = (fields: Partial<DayTotal>): DayTotal => ({
    day: "2026-11-01",
    kcal: 2000,
    protein_g: 100,
    carbs_g: 200,
    fat_g: 50,
    restaurant_day: false,
    incomplete: false,
    ...fields,
  });

  it("averages over every logged Day, Restaurant Days at their flat value", () => {
    const summary = summarizeMeals([
      total({ kcal: 2000 }),
      total({ kcal: 1000, incomplete: true }),
      total({ kcal: 5000, restaurant_day: true }),
      total({ kcal: 2000 }),
    ]);

    expect(summary).toEqual({
      days: 4,
      restaurantDays: 1,
      incompleteDays: 1,
      averageKcal: 2500,
    });
  });

  it("has no average with nothing logged", () => {
    expect(summarizeMeals([]).averageKcal).toBeNull();
  });
});

describe("historyStart", () => {
  it("starts all of history at its oldest Day", () => {
    expect(historyStart(["2026-03-01", "2025-06-10"], "2026-11-15")).toBe(
      "2025-06-10",
    );
  });

  it("shows at least a week, so one recent point is not stretched wide", () => {
    expect(historyStart(["2026-11-14"], "2026-11-15")).toBe("2026-11-09");
    expect(historyStart([], "2026-11-15")).toBe("2026-11-09");
  });
});
