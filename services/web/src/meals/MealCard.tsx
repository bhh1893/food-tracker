import { Button } from "react-aria-components";

import { PencilIcon } from "../components/PencilIcon";
import { blockClass } from "../components/tones";
import { formatKcal } from "../nutrition/totals";
import { MealContents } from "./MealContents";
import { mealName, type Meal } from "./meals";

interface MealCardProps {
  meal: Meal;
  onEdit: () => void;
}

// The pencil beside the title opens the Meal sheet (ADR 0008). Only the button
// edits, so a tap meant to scroll the feed cannot open a sheet by accident. The
// card shows no time: the feed's order already says which Meal came first.
//
// A Food Meal shows its calories, but none while its total is Incomplete: a partial
// number would read as the whole (ADR 0048).
export function MealCard({ meal, onEdit }: MealCardProps) {
  const name = mealName(meal.label);
  return (
    <article
      aria-label={name}
      className={blockClass[meal.kind === "restaurant" ? "restaurant" : "food"]}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 flex-1 font-display text-xl font-semibold wrap-break-word">
          {name}
        </h3>
        {meal.kind === "foods" && !meal.total.incomplete && (
          <p className="shrink-0 text-sm font-semibold">
            {formatKcal(meal.total.kcal)}
          </p>
        )}
        {/* -m-2 with p-2 gives a 36px tap target without pushing the title down. */}
        <Button
          aria-label={`Edit ${name}`}
          className="-m-2 rounded-lg p-2 data-pressed:bg-card"
          onPress={onEdit}
        >
          <PencilIcon />
        </Button>
      </div>
      <MealContents meal={meal} />
    </article>
  );
}
