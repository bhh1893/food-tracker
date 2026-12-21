import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { App } from "../App";
import { emptyDay, signedInAs } from "../test-handlers";
import { renderAt } from "../test-render";
import { server } from "../test-server";
import { loadDashboard } from "./loadDashboard";

// A spy that still runs the real import(), so the screen behaves as in
// production and the test can see when the chunk was asked for.
vi.mock("./loadDashboard", { spy: true });

// Its own file: React.lazy calls its loader once per module instance, so a test
// before this one that showed a chart would leave nothing to observe.
it("imports the chart chunk on the first Visuals visit, not on Home or History", async () => {
  server.use(signedInAs("member"), ...emptyDay);
  renderAt("/meals", <App />);
  await screen.findByText("No Meals on this Day.");
  await userEvent.click(screen.getByRole("link", { name: "History" }));
  await screen.findByText("No Meals in this range.");
  expect(loadDashboard).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("link", { name: "Visuals" }));

  expect(loadDashboard).toHaveBeenCalledOnce();
  expect(
    await screen.findByText("No Meals in this range."),
  ).toBeInTheDocument();
});
