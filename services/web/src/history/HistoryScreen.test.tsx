import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { renderAt } from "../test-render";
import { server } from "../test-server";
import { HistoryScreen } from "./HistoryScreen";

// The list itself is covered by MealDays.test.tsx; here the endpoint only needs an
// answer.
beforeEach(() => {
  server.use(
    http.get("*/api/v1/meal-days", () =>
      HttpResponse.json({ items: [], next_cursor: null }),
    ),
  );
});

const url = () => screen.getByLabelText("url");
const range = () => screen.getByRole("combobox", { name: "Range" });

describe("the History frame", () => {
  it("opens on 30 days, with no kind switch and no Dashboard", () => {
    renderAt("/history", <HistoryScreen />);

    expect(
      screen.getByRole("heading", { level: 1, name: "History" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(range()).toHaveValue("30d");
    // The Dashboard has its own tab now (ADR 0044).
    expect(
      screen.queryByRole("button", { name: /^Dashboard/ }),
    ).not.toBeInTheDocument();
  });

  it("opens a link from before ADR 0047, and drops its params on the first change", async () => {
    renderAt(
      "/history?tab=old&id=e1&name=Old+pick&dash=open",
      <HistoryScreen />,
    );

    expect(
      await screen.findByText("No Meals in this range."),
    ).toBeInTheDocument();

    await userEvent.selectOptions(range(), "90 days");

    expect(url()).toHaveTextContent(/^\/history\?range=90d$/);
  });
});
