import { DEFAULT_CATEGORY, categoryName } from "../catalog/restaurantCategory";
import { CategoryIcon } from "../components/CategoryIcon";
import { formatAmount, type Meal } from "./meals";

// What a Meal holds: its Foods and amounts, or its Restaurants, one a row, each with
// its Category's icon. Screen readers hear the Category after the name, except
// dining, which almost every Restaurant is.
export function MealContents({ meal }: { meal: Meal }) {
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {meal.kind === "restaurant"
        ? meal.restaurants.map((restaurant) => (
            <li
              key={restaurant.id}
              className="flex min-w-0 items-center gap-2.5 py-1 font-semibold"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-card">
                <CategoryIcon category={restaurant.category} />
              </span>
              <span className="min-w-0 wrap-break-word">{restaurant.name}</span>
              {restaurant.category !== DEFAULT_CATEGORY && (
                <span className="sr-only">
                  ({categoryName(restaurant.category)})
                </span>
              )}
            </li>
          ))
        : meal.food_entries.map((entry, index) => (
            <li key={index} className="flex justify-between gap-3">
              <span className="min-w-0 wrap-break-word">{entry.food.name}</span>
              <span className="shrink-0 font-semibold">
                {formatAmount(entry)}
              </span>
            </li>
          ))}
    </ul>
  );
}
