import { toDay } from "./day";

// When a Meal happened (ADR 0006): an instant with an offset, plus the IANA zone
// the server uses to work out its Day.

const pad = (value: number) => String(value).padStart(2, "0");

export function currentTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

// "HH:mm", the value a time input holds.
function timeOfDay(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// toISOString() would also be valid RFC 3339, but it says UTC, and the feed shows
// the clock time written in occurred_at.
export function toRfc3339(date: Date) {
  const minutesEast = -date.getTimezoneOffset();
  const sign = minutesEast < 0 ? "-" : "+";
  const offsetHours = pad(Math.floor(Math.abs(minutesEast) / 60));
  const offsetMinutes = pad(Math.abs(minutesEast) % 60);
  const clock = `${timeOfDay(date)}:${pad(date.getSeconds())}`;
  return `${toDay(date)}T${clock}${sign}${offsetHours}:${offsetMinutes}`;
}

// A local clock time on a Day. Date() reads its fields as local time, which is the
// time the user typed.
export function onDay(day: string, time: string, seconds = 0) {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(
    Number(year),
    Number(month) - 1,
    Number(dayOfMonth),
    hours,
    minutes,
    seconds,
  );
}

// Now, moved onto the viewed Day (ADR 0013).
export function defaultOccurredAt(day: string, now: Date = new Date()) {
  return day === toDay(now)
    ? now
    : onDay(day, timeOfDay(now), now.getSeconds());
}
