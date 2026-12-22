import { Link } from "react-router";

import {
  categoryName,
  type RestaurantCategory,
} from "../catalog/restaurantCategory";
import { BigNumber } from "../components/BigNumber";
import { formatWhole, type DayTotal } from "./totals";

// A deep link: the URL carries the filter, so the Foods page opens already showing
// only the Foods that need a label (ADR 0032). Back returns to this Day.
const MISSING_FOODS = "/profile/foods?missing=1";

const sectionClass = "flex flex-col gap-2";

// The viewed Day's calories and macros, leading Home's panel (ADR 0023, ADR 0048).
// Two Days are not a plain sum, and each says so rather than pass as one. A
// Restaurant Day shows no numbers at all: the Day is not being tracked, and its
// flat value would read like a real count. An Incomplete Day under-reports. The
// server never marks a Day as both.
//
// `categories` are the Day's Restaurants' Categories (ADR 0041). The total does not
// carry them, so they come from the Day's Meals.
export function DayTotalSummary({
  total,
  categories,
}: {
  total: DayTotal;
  categories: readonly RestaurantCategory[];
}) {
  if (total.restaurant_day) {
    return (
      <section aria-label="Day total" className={sectionClass}>
        <p className="font-display text-5xl leading-none font-semibold">
          Cheat day
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto">Not tracking calories.</p>
          <ul className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <li
                key={category}
                className="rounded-full bg-card px-3 py-1 text-sm font-semibold"
              >
                {categoryName(category)}
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }
  return (
    <section aria-label="Day total" className={sectionClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BigNumber value={formatWhole(total.kcal)} unit="cal" />
        {total.incomplete && (
          <Link
            to={MISSING_FOODS}
            className="shrink-0 rounded-full bg-warn-soft px-3 py-1 text-sm font-semibold text-warn-ink"
          >
            Incomplete <span aria-hidden="true">›</span>
          </Link>
        )}
      </div>
      <Macros total={total} />
      {total.incomplete && (
        <p className="text-sm">
          Some Foods have no Nutrition or Piece Weight yet, so the real total is
          higher. Tap Incomplete to finish them.
        </p>
      )}
    </section>
  );
}

// Null macros are unknown, not zero: "0 g" would be a false number.
function Macros({ total }: { total: DayTotal }) {
  const { protein_g, carbs_g, fat_g } = total;
  if (protein_g === null || carbs_g === null || fat_g === null) {
    return <p>Macros: no data</p>;
  }
  const macros = [
    { name: "protein", grams: protein_g },
    { name: "carbs", grams: carbs_g },
    { name: "fat", grams: fat_g },
  ];
  return (
    <p className="flex flex-wrap gap-x-5">
      {macros.map(({ name, grams }) => (
        <span key={name}>
          <span className="font-display text-xl font-semibold">
            {formatWhole(grams)} g
          </span>{" "}
          {name}{" "}
        </span>
      ))}
    </p>
  );
}
