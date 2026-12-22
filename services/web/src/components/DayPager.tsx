import type { MouseEvent } from "react";
import { Button } from "react-aria-components";

import { addDays, formatDay, parseDay } from "../lib/day";
import { useViewedDay } from "../lib/useViewedDay";
import { usePanelTone } from "../shell/usePanelTone";
import { buttonFill } from "./tones";

const stepClass =
  "flex size-11 items-center justify-center rounded-full data-disabled:opacity-40 data-pressed:bg-card/40";

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function Arrow({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

// Desktop browsers open the picker only from their small calendar icon. The input
// covers the whole date here, so ask for the picker on any click.
function openPicker(event: MouseEvent<HTMLInputElement>) {
  event.currentTarget.showPicker();
}

// ADR 0013. The Day stays in the URL, so this holds no state of its own. It sits in
// Home's panel and takes its text color, whichever color that is.
export function DayPager() {
  const { day, today, isToday, setDay } = useViewedDay();
  const tone = usePanelTone();
  const date = parseDay(day);

  return (
    <div className="flex items-center gap-1">
      {/* The native picker, invisible, laid over the title: the phone's own date
          wheel for free, with the styled text showing through. */}
      <label className="relative mr-auto flex min-w-0 flex-col">
        <span className="font-display text-3xl leading-tight font-semibold">
          {isToday ? "Today" : WEEKDAY.format(date)}
        </span>
        <span className="text-sm font-semibold">
          {isToday ? formatDay(day) : MONTH_DAY.format(date)}
        </span>
        <input
          type="date"
          aria-label="Choose Day"
          className="absolute inset-0 w-full text-base opacity-0"
          value={day}
          max={today}
          onClick={openPicker}
          onChange={({ target }) => {
            // A picker's Clear button sends an empty value.
            if (target.value !== "") {
              setDay(target.value);
            }
          }}
        />
      </label>
      {!isToday && (
        <Button
          className={`shrink-0 rounded-full px-4 py-2 font-display text-sm font-semibold text-on-fill data-pressed:brightness-90 ${buttonFill[tone]}`}
          onPress={() => {
            setDay(today);
          }}
        >
          Go to Today
        </Button>
      )}
      <Button
        aria-label="Previous Day"
        className={stepClass}
        onPress={() => {
          setDay(addDays(day, -1));
        }}
      >
        <Arrow path="m15 5-7 7 7 7" />
      </Button>
      <Button
        aria-label="Next Day"
        className={`-mr-3 ${stepClass}`}
        isDisabled={isToday}
        onPress={() => {
          setDay(addDays(day, 1));
        }}
      >
        <Arrow path="m9 5 7 7-7 7" />
      </Button>
    </div>
  );
}
