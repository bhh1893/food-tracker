import { useState } from "react";
import { Button, ToggleButton } from "react-aria-components";
import { useSearchParams } from "react-router";

import {
  filterItems,
  parseFilters,
  toSearchParams,
  type CatalogFilters,
} from "../catalog/catalogFilters";
import {
  foodCatalog,
  restaurantCatalog,
  type Catalog,
  type CatalogItem,
} from "../catalog/catalogs";
import { LIST_LIMIT, useCatalogList } from "../catalog/queries";
import { CategoryChips } from "../catalog/CategoryChips";
import { categoryName } from "../catalog/restaurantCategory";
import { RestaurantSheet } from "../catalog/RestaurantSheet";
import { CategoryIcon } from "../components/CategoryIcon";
import { chipClass, fieldBoxClass } from "../components/formStyles";
import { MainButton } from "../components/MainButton";
import { ProblemAlert } from "../components/ProblemAlert";
import { blockClass } from "../components/tones";
import { FoodSheet } from "../foods/FoodSheet";
import { Panel } from "../shell/Panel";

const tagClass = "rounded-full bg-inset px-2 text-sm text-on-inset";

interface CatalogPageProps {
  catalog: Catalog;
}

// Which sheet is open: an item's id, or null for the Add sheet. Not in the URL
// (ADR 0032): Back closes nothing, and a shared link never opens a form.
type OpenSheet = { id: string | null } | null;

// ADR 0032: one page per Catalog under Profile, to search, create, rename, archive
// and delete what logging created. The whole Catalog loads once and every filter runs
// in the browser, so typing never waits on the network.
export function CatalogPage({ catalog }: CatalogPageProps) {
  const hasNutrition = catalog === foodCatalog;
  const hasCategory = catalog === restaurantCatalog;
  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params, {
    nutrition: hasNutrition,
    category: hasCategory,
  });
  const list = useCatalogList(catalog, filters.archived);
  const [open, setOpen] = useState<OpenSheet>(null);

  // Replace, not push: Back should leave the page, not undo each keystroke.
  function update(change: Partial<CatalogFilters>) {
    setParams(toSearchParams({ ...filters, ...change }), { replace: true });
  }

  const close = () => {
    setOpen(null);
  };
  const openItem = ({ id }: { id: string }) => {
    setOpen({ id });
  };

  return (
    // Laid out like Home's window: at least a screen tall above the bar, so the Add
    // button sits at the bottom even on a short list. No Back link: tapping
    // Profile in the bar returns there.
    <main className="flex min-h-[calc(100dvh-var(--tab-bar-footprint))] flex-col">
      {/* Pinned, so the search and filters stay in reach on a long list. */}
      <Panel title={catalog.plural} pinned>
        <div
          className={`flex items-center ${fieldBoxClass} rounded-full focus-within:ring-2 focus-within:ring-action`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="ml-4 size-5 shrink-0 text-faint"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label={`Search ${catalog.plural}`}
            placeholder="Name contains"
            className="w-full min-w-0 bg-transparent p-3 text-base outline-none"
            value={filters.q}
            onChange={({ target }) => {
              update({ q: target.value });
            }}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {hasNutrition && (
            <ToggleButton
              className={chipClass}
              isSelected={filters.missing}
              onChange={(missing) => {
                update({ missing });
              }}
            >
              No nutrition yet
            </ToggleButton>
          )}
          {hasCategory && (
            <CategoryChips
              value={filters.category}
              onChange={(category) => {
                update({ category });
              }}
            />
          )}
          <ToggleButton
            className={chipClass}
            isSelected={filters.archived}
            onChange={(archived) => {
              update({ archived });
            }}
          >
            Show archived
          </ToggleButton>
        </div>
      </Panel>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-4 pb-(--tab-bar-gap)">
        {list.error && <ProblemAlert error={list.error} />}
        {list.data ? (
          <Results
            catalog={catalog}
            all={list.data}
            filters={filters}
            onOpen={openItem}
          />
        ) : (
          !list.error && (
            <p role="status" className="text-faint">
              Loading...
            </p>
          )
        )}

        {/* Sticky just above the bar, and last in the page, so when scrolled to the end
            it rests below the last item instead of covering it. */}
        <MainButton
          large
          className="sticky bottom-[calc(var(--tab-bar-footprint)+var(--tab-bar-gap))] mt-auto w-full"
          onPress={() => {
            setOpen({ id: null });
          }}
        >
          Add {catalog.label}
        </MainButton>
      </div>

      {/* Keyed on the item, so opening a clashing item from a sheet starts a fresh
          form instead of keeping this one's draft. */}
      {open &&
        (hasNutrition ? (
          <FoodSheet
            key={open.id ?? "new"}
            foodId={open.id}
            manage
            onClose={close}
            onOpen={openItem}
          />
        ) : (
          <RestaurantSheet
            key={open.id ?? "new"}
            itemId={open.id}
            onClose={close}
            onOpen={openItem}
          />
        ))}
    </main>
  );
}

interface ResultsProps {
  catalog: Catalog;
  all: CatalogItem[];
  filters: CatalogFilters;
  onOpen: (item: CatalogItem) => void;
}

function Results({ catalog, all, filters, onOpen }: ResultsProps) {
  const items = filterItems(all, filters);
  return (
    <>
      {/* The cap is never silent (ADR 0032): a full answer may have left some out. */}
      {all.length === LIST_LIMIT && (
        <p className="text-sm text-muted">
          Showing the first {LIST_LIMIT.toLocaleString("en-US")}{" "}
          {catalog.plural}.
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-faint">
          {all.length === 0
            ? `No ${catalog.plural} yet.`
            : `No ${catalog.plural} match.`}
        </p>
      ) : (
        <ul aria-label={catalog.plural} className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Button
                className={`flex w-full flex-col items-stretch gap-1 text-left font-sans font-normal data-pressed:brightness-95 ${blockClass.profile}`}
                onPress={() => {
                  onOpen(item);
                }}
              >
                <span className="flex max-w-full flex-wrap items-center gap-2">
                  {/* Breaks inside a word only when the name has no space to break at. */}
                  <span className="min-w-0 font-display text-lg font-semibold wrap-anywhere">
                    {item.name}
                  </span>
                  {item.category !== undefined && (
                    <span className="flex items-center gap-1 rounded-full bg-restaurant-panel px-2 text-sm text-on-restaurant">
                      <CategoryIcon category={item.category} />
                      {categoryName(item.category)}
                    </span>
                  )}
                  {item.archived && <span className={tagClass}>Archived</span>}
                </span>
                {catalog === foodCatalog && <NutritionLine item={item} />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const grams = (value: number) => `${String(value)} g`;

// A Food's label as entered: calories per Basis, then the three macros.
function NutritionLine({ item }: { item: CatalogItem }) {
  const { nutrition } = item;
  if (nutrition == null) {
    return (
      <span className="self-start rounded-full bg-warn-soft px-2 text-sm text-warn-ink">
        No nutrition yet
      </span>
    );
  }
  return (
    <span className="flex flex-wrap justify-between gap-x-3 text-sm">
      <span className="font-semibold">
        {String(nutrition.kcal)} cal per {grams(nutrition.basis_g)}
      </span>{" "}
      <span>
        P {grams(nutrition.protein_g)} · C {grams(nutrition.carbs_g)} · F{" "}
        {grams(nutrition.fat_g)}
      </span>
    </span>
  );
}
