import { useInfiniteQuery } from "@tanstack/react-query";

import { api, unwrap } from "../api/client";
import type { components } from "../api/schema";
import type { RestaurantCategory } from "../catalog/restaurantCategory";

export type MealDay = components["schemas"]["MealDay"];
type MealDayPage = components["schemas"]["MealDayPage"];

// One page of Recent Days, whatever a Day holds. next_cursor is opaque to the
// list: null ends it, anything else is handed back to ask for the next page.
export interface DayPage<T> {
  items: T[];
  next_cursor: string | null;
}

// Every Meal write and Food write marks these stale, since any of them can change
// what a Day lists.
export const MEAL_DAYS_KEY = "meal-days";

// Days per request. The API's default, written out so a test can count on it.
export const DAYS_PER_PAGE = 20;

// Days with Meals from `from` to `to`, newest first, a page at a time. A null
// `from` means all of history. pageParam is the cursor (ADR 0006): null for the
// first page, then each page's opaque next_cursor; a null next_cursor ends the
// list. A new range is a new key, so it starts over from the first page.
//
// `q` keeps only the Days with a Food or Restaurant whose name contains it. The
// server filters, not the browser: with paging, the browser only ever holds the
// pages loaded so far and would miss older matches (ADR 0033). Each `q` is its own
// key, so it is cached on its own and starts from the first page too.
//
// `category` keeps only the Days with a Restaurant of it (ADR 0041), and is its own
// key for the same reasons.
export function useMealDays(
  from: string | null,
  to: string,
  q: string,
  category: RestaurantCategory | null,
) {
  return useInfiniteQuery({
    queryKey: [MEAL_DAYS_KEY, from, to, q, category],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/v1/meal-days", {
          params: {
            query: {
              from,
              to,
              // Left out when empty, so no filter is no `q` at all.
              ...(q === "" ? {} : { q }),
              ...(category === null ? {} : { category }),
              cursor: pageParam,
              limit: DAYS_PER_PAGE,
            },
          },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last: MealDayPage) => last.next_cursor,
  });
}
