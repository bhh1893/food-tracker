import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeAll, describe, expect, it } from "vitest";

import { addDays, formatDay, toDay } from "../lib/day";
import type { DayTotal } from "../nutrition/totals";
import { aMeal } from "../test-handlers";
import { renderAt } from "../test-render";
import { server } from "../test-server";
import { loadDashboard } from "./loadDashboard";
import { VisualsScreen } from "./VisualsScreen";

// The chart library takes seconds to import on a busy machine, longer than findBy*
// waits, so the first test to show a chart would fail for its place in the file.
// VisualsScreen.lazy.test.tsx checks when the screen itself asks for the chunk.
beforeAll(async () => {
  await loadDashboard();
});

const today = toDay(new Date());
const daysAgo = (n: number) => addDays(today, -n);

const aTotal = (day: string, fields: Partial<DayTotal> = {}): DayTotal => ({
  day,
  kcal: 2000,
  protein_g: 150,
  carbs_g: 200,
  fat_g: 60,
  restaurant_day: false,
  incomplete: false,
  ...fields,
});

// Stands in for the endpoints the screen reads. Like the API, it filters by the
// inclusive Day range and answers newest first.
function fakeDashboardApi({
  totals = [] as DayTotal[],
  restaurantDayKcal = 5000,
}) {
  const requests: URL[] = [];
  const inRange = (url: URL) => {
    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "~";
    return ({ day }: { day: string }) => day >= from && day <= to;
  };
  const newestFirst = (a: { day: string }, b: { day: string }) =>
    b.day.localeCompare(a.day);

  server.use(
    http.get("*/api/v1/days", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return HttpResponse.json(
        totals
          .filter(inRange(url))
          .toSorted(newestFirst)
          // The server applies the User's current value on every read.
          .map((total) =>
            total.restaurant_day
              ? { ...total, kcal: restaurantDayKcal }
              : total,
          ),
      );
    }),
    // Asked with limit=1 for the newest Meal on or before a Day: how the screen
    // finds out whether history goes further back.
    http.get("*/api/v1/meals", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const newest = totals.filter(inRange(url)).toSorted(newestFirst)[0];
      return HttpResponse.json({
        items: newest === undefined ? [] : [aMeal({ day: newest.day })],
        next_cursor: null,
      });
    }),
  );
  const calls = (path: string) =>
    requests.filter((url) => url.pathname.endsWith(path));
  return { calls };
}

const url = () => screen.getByLabelText("url");
const range = () => screen.getByRole("combobox", { name: "Range" });
const average = () => screen.getByRole("region", { name: "Average per Day" });
const tile = (label: string) => {
  const term = screen.getByText(label, { selector: "dt" });
  // The tile is the <div> holding the label and its value.
  return term.parentElement ?? term;
};

// A chart's view switch: chart (the default) or table.
const viewSwitch = (title: string) =>
  screen.findByRole("radiogroup", { name: `${title} view` });

// The table view holds the same points as the chart's SVG, and reads as text, so
// that is what these tests read. TrendChart.test.tsx checks the marks themselves.
async function tableRows(title: string) {
  await userEvent.click(
    within(await viewSwitch(title)).getByRole("radio", { name: "Table" }),
  );
  const table = screen.getByRole("table", { name: title });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    );
}

describe("the Visuals frame", () => {
  it("opens on the charts over 30 days, with no kind switch", async () => {
    fakeDashboardApi({ totals: [aTotal(daysAgo(1))] });
    renderAt("/visuals", <VisualsScreen />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Visuals" }),
    ).toBeInTheDocument();
    expect(range()).toHaveValue("30d");
    expect(
      screen.queryByRole("radiogroup", { name: "Kind" }),
    ).not.toBeInTheDocument();
    expect(await viewSwitch("Calories per Day")).toBeInTheDocument();
  });

  it("reads an old /dashboards query, ignoring what it no longer shows", async () => {
    fakeDashboardApi({ totals: [aTotal(daysAgo(1))] });
    renderAt(
      "/visuals?tab=old&id=e1&name=Old+pick&range=90d",
      <VisualsScreen />,
    );

    expect(range()).toHaveValue("90d");
    expect(await viewSwitch("Calories per Day")).toBeInTheDocument();
  });
});

describe("the Meals Dashboard", () => {
  it("charts calories per Day over the last 30 days", async () => {
    const api = fakeDashboardApi({
      totals: [
        aTotal(daysAgo(1), { kcal: 2400 }),
        aTotal(daysAgo(3), { kcal: 1600 }),
        aTotal(daysAgo(40)),
      ],
    });
    renderAt("/visuals", <VisualsScreen />);

    expect(await tableRows("Calories per Day")).toEqual([
      [formatDay(daysAgo(1)), "2,400 cal", "P 150 g · C 200 g · F 60 g"],
      [formatDay(daysAgo(3)), "1,600 cal", "P 150 g · C 200 g · F 60 g"],
    ]);
    expect(average()).toHaveTextContent("2,000 cal");
    expect(average()).toHaveTextContent("over 2 days");
    const [request] = api.calls("/days");
    expect(request?.searchParams.get("from")).toBe(daysAgo(29));
    expect(request?.searchParams.get("to")).toBe(today);
  });

  it("charts a Restaurant Day at the flat value, and marks an Incomplete Day", async () => {
    fakeDashboardApi({
      totals: [
        aTotal(daysAgo(1), {
          kcal: 5000,
          protein_g: null,
          carbs_g: null,
          fat_g: null,
          restaurant_day: true,
        }),
        aTotal(daysAgo(2), { kcal: 900, incomplete: true }),
        aTotal(daysAgo(3), { kcal: 2100 }),
      ],
    });
    renderAt("/visuals", <VisualsScreen />);

    // The chart's legend names the Restaurant Day point and the ring. Not "ate
    // out": that is one Restaurant Category of three (ADR 0041).
    await viewSwitch("Calories per Day");
    const legend = screen.getAllByRole("list")[0];
    expect(legend).toHaveTextContent(/^restaurantincomplete$/);
    expect(tile("restaurant Days")).toHaveTextContent("1");
    expect(tile("incomplete Days")).toHaveTextContent("1");

    const rows = await tableRows("Calories per Day");

    expect(rows[0]).toEqual([formatDay(daysAgo(1)), "5,000 cal", "restaurant"]);
    expect(rows[1]).toEqual([
      formatDay(daysAgo(2)),
      "900 cal",
      "incomplete · P 150 g · C 200 g · F 60 g",
    ]);
  });

  it("asks for the range the chip names, and all of history without a start", async () => {
    const api = fakeDashboardApi({ totals: [aTotal(daysAgo(400))] });
    renderAt("/visuals", <VisualsScreen />);
    await screen.findByText("No Meals in this range.");

    await userEvent.selectOptions(range(), "90 days");
    await waitFor(() => {
      expect(api.calls("/days").at(-1)?.searchParams.get("from")).toBe(
        daysAgo(89),
      );
    });
    expect(url()).toHaveTextContent("/visuals?range=90d");

    await userEvent.selectOptions(range(), "All");

    const [row] = await tableRows("Calories per Day");
    // An older year is written out, or two Novembers would look the same.
    expect(row?.[0]).toBe(
      `${formatDay(daysAgo(400))} ${daysAgo(400).slice(0, 4)}`,
    );
    // The API takes 366 Days at a time, so the screen read a second window, ending
    // on the newest Meal older than the first.
    expect(
      api
        .calls("/days")
        .slice(-2)
        .map((request) => request.searchParams.get("to")),
    ).toEqual([today, daysAgo(400)]);
  });

  it("holds the average's place while the numbers load", async () => {
    server.use(
      http.get("*/api/v1/days", async () => {
        await delay("infinite");
      }),
    );
    renderAt("/visuals", <VisualsScreen />);

    expect(average()).toHaveTextContent("– cal");
    expect(average()).not.toHaveTextContent("over");
    expect(await screen.findByText("Loading...")).toBeInTheDocument();
  });

  it("shows a failed read under the panel, with no average", async () => {
    // A 4xx, which the client does not retry.
    server.use(
      http.get("*/api/v1/days", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Range too wide", status: 422 },
          {
            status: 422,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
    );
    renderAt("/visuals", <VisualsScreen />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Range too wide",
    );
    expect(average()).toHaveTextContent("– cal");
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });

  it("reads the Day Totals once, for the panel and the chart together", async () => {
    const api = fakeDashboardApi({ totals: [aTotal(daysAgo(1))] });
    renderAt("/visuals", <VisualsScreen />);

    await viewSwitch("Calories per Day");
    expect(api.calls("/days")).toHaveLength(1);
  });

  it("says when nothing was logged", async () => {
    fakeDashboardApi({});
    renderAt("/visuals", <VisualsScreen />);

    expect(
      await screen.findByText("No Meals in this range."),
    ).toBeInTheDocument();
    expect(average()).toHaveTextContent("– cal");
    expect(average()).toHaveTextContent("over 0 days");
  });
});
