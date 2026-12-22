import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  Button,
  Disclosure,
  DisclosurePanel,
  Heading,
} from "react-aria-components";
import { Link } from "react-router";

import {
  categoryName,
  type RestaurantCategory,
} from "../catalog/restaurantCategory";
import { CategoryIcon } from "../components/CategoryIcon";
import { Chevron } from "../components/Chevron";
import { LoadMore } from "../components/LoadMore";
import { ProblemAlert } from "../components/ProblemAlert";
import { blockClass } from "../components/tones";
import { dayTitleParts, formatDayTitle } from "./dayTitle";
import type { DayPage } from "./queries";

const buttonClass =
  "rounded-2xl border-2 border-action p-3 text-base text-action-ink data-pressed:bg-action-soft";

interface RecentDaysProps<T> {
  pages: UseInfiniteQueryResult<InfiniteData<DayPage<T>>>;
  // Said when the Range has no Day, e.g. "No Meals in this range."
  empty: string;
  // A line at the top of the list about the Days listed, e.g. how many match a filter.
  summary?: string | undefined;
  // One block per Day, usually a <DayBlock>. Every block starts closed.
  renderDay: (item: T) => ReactNode;
}

// ADR 0033's Recent Days: the Days in the Range, newest first, one block each, loaded
// a page at a time as the list nears its end. The caller supplies the pages and how
// a Day looks; this owns the paging, the status and the retry.
export function RecentDays<T>({
  pages,
  empty,
  summary,
  renderDay,
}: RecentDaysProps<T>) {
  const days = pages.data?.pages.flatMap((page) => page.items) ?? [];
  const { error, hasNextPage, isFetchingNextPage } = pages;

  return (
    // No visible title: the blocks speak for themselves. The region keeps a name for
    // screen readers, which list it among the page's landmarks.
    <section aria-label="Days" className="flex flex-col gap-3">
      {summary !== undefined && <p className="text-sm text-muted">{summary}</p>}
      {/* Which Days are open is not kept in the URL (ADR 0033): opening a Day
          is a quick look, not a setting. */}
      {days.map(renderDay)}
      {!pages.isPending && error === null && days.length === 0 && (
        <p className="text-faint">{empty}</p>
      )}
      <Status
        pages={pages.data?.pages}
        isPending={pages.isPending}
        isFetchingNextPage={isFetchingNextPage}
        hasNextPage={hasNextPage}
      />
      {error !== null && (
        <div className="flex flex-col gap-3">
          <ProblemAlert error={error} />
          <Button
            className={buttonClass}
            // The first page failed, or a later one: read the one that did.
            onPress={() =>
              void (pages.data === undefined
                ? pages.refetch()
                : pages.fetchNextPage())
            }
          >
            Try again
          </Button>
        </div>
      )}
      {/* Unmounted while a page is in flight, so it remounts after each load and
          asks again if the end is still in view. Gone on an error, so a failing
          page is not asked for in a loop. */}
      {hasNextPage && !isFetchingNextPage && error === null && (
        <LoadMore
          className={buttonClass}
          onShow={() => {
            // cancelRefetch: false, so a second call while a page is in flight
            // is a no-op instead of restarting that request.
            void pages.fetchNextPage({ cancelRefetch: false });
          }}
        />
      )}
    </section>
  );
}

interface StatusProps {
  pages: { items: unknown[] }[] | undefined;
  isPending: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
}

// One live region, always in the page. A screen reader speaks a live region's
// text when it changes, but only if the region was already there: one that
// mounts with its text already in it is often missed. role="status" is polite, so
// it waits until the reader finishes what it is saying.
function Status({
  pages,
  isPending,
  isFetchingNextPage,
  hasNextPage,
}: StatusProps) {
  let text = "";
  let visible = true;
  if (isPending) {
    text = "Loading...";
  } else if (isFetchingNextPage) {
    text = "Loading more...";
  } else if (pages !== undefined && pages.length > 1) {
    // Said, not shown: the new rows are on the screen already.
    const added = pages.at(-1)?.items.length ?? 0;
    text = hasNextPage
      ? `Loaded ${String(added)} more Days.`
      : `Loaded ${String(added)} more Days, the last in this range.`;
    visible = false;
  }
  return (
    <p
      role="status"
      className={visible && text !== "" ? "text-faint" : "sr-only"}
    >
      {text}
    </p>
  );
}

interface DayBlockProps {
  day: string;
  // On a Restaurant Day, its Restaurants' Categories (ADR 0041): each drawn as its
  // icon after the title, and read out after it, e.g. "dining, boba". Empty on any
  // other Day.
  categories?: readonly RestaurantCategory[];
  children: ReactNode;
}

// One Day of Recent Days: a color block with the Day's title, which opens to its
// contents beside a round arrow button to the same Day on Home, where it can be
// changed. Pink is only for a Restaurant Day (ADR 0048). Its icons and spoken label
// say the same, so nobody has to tell pink from green.
export function DayBlock({ day, categories = [], children }: DayBlockProps) {
  const title = formatDayTitle(day);
  const { weekday, date } = dayTitleParts(day);
  const spoken = [title, ...categories.map(categoryName)].join(", ");
  const tone = categories.length > 0 ? "restaurant" : "food";
  return (
    <Disclosure className={`group ${blockClass[tone]}`}>
      {/* Level 2: the list has no heading of its own to sit under. */}
      <Heading level={2}>
        <Button
          slot="trigger"
          // Spoken as "Friday (11/13/26), dining": the spans alone would run
          // together.
          aria-label={spoken}
          // The negative margin undoes the block's padding and p-4 puts it back
          // inside the button, so a tap anywhere on a closed block opens it.
          className="-m-4 flex w-[calc(100%+2rem)] items-center gap-2 rounded-3xl p-4 text-left data-pressed:bg-card/50"
        >
          <span className="font-display text-xl font-semibold">{weekday}</span>
          <span className="text-sm font-semibold">{date}</span>
          {/* The icons carry no text: the button's label names each one. The
              negative margin keeps a block with icons as tall as one without. */}
          <span className="ml-auto flex gap-1.5">
            {categories.map((category) => (
              <span
                key={category}
                className="-my-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-card"
              >
                <CategoryIcon category={category} />
              </span>
            ))}
          </span>
          <span>
            <Chevron className="text-inherit" />
          </span>
        </Button>
      </Heading>
      <DisclosurePanel>
        <div className="flex pt-3">
          {/* min-w-0 lets a long Meal wrap instead of pushing the arrow out. */}
          <div className="min-w-0 flex-1">{children}</div>
          {/* A plain link, not a button: it changes the URL, so long-press and
              the back button work, and Home reads the Day from ?day= (ADR 0013).
              Its own column the full height of the contents: a tall target
              that adds no row under the list. Only the round button inside
              is drawn, but a tap anywhere in the column follows the link;
              group/arrow lets the button show the column's pressed state. */}
          <Link
            to={`/meals?day=${day}`}
            aria-label={`Open ${title} on Home`}
            className="group/arrow -mr-2 flex w-14 shrink-0 items-center justify-center"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-action text-on-fill group-active/arrow:bg-action-pressed">
              <ArrowRight />
            </span>
          </Link>
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}

function ArrowRight() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}
