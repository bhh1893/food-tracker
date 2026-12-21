import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createQueryClient } from "./api/query-client";
import { App } from "./App";
import { reloadIntoSignIn } from "./auth/reload";
import { panelTone, type PanelTone } from "./components/tones";
import { toDay } from "./lib/day";
import { CurrentUrl } from "./test-current-url";
import {
  aMeal,
  aRestaurantMeal,
  cafe,
  emptyDay,
  fakeMealApi,
  signedInAs,
} from "./test-handlers";
import { server } from "./test-server";

// jsdom cannot navigate, so the tests check that a reload was asked for.
vi.mock("./auth/reload");

function renderAt(path: string, client = createQueryClient()) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <CurrentUrl />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const tab = (name: string) =>
  within(screen.getByRole("navigation", { name: "Tabs" })).getByRole("link", {
    name,
  });
const findTab = async (name: string) =>
  within(await screen.findByRole("navigation", { name: "Tabs" })).getByRole(
    "link",
    { name },
  );

// Exact classes, since the color is the behavior: one tone for both, always.
function expectPanelAndBar(tone: PanelTone) {
  const panel = screen.getByRole("heading", { level: 1 }).closest("header");
  expect(panel).toHaveClass(panelTone[tone]);
  expect(screen.getByRole("navigation", { name: "Tabs" })).toHaveClass(
    panelTone[tone],
  );
}

const pendingHeading = () =>
  screen.findByRole("heading", { name: "Waiting for approval" });

const unauthorized = () => new HttpResponse(null, { status: 401 });

beforeEach(() => {
  vi.mocked(reloadIntoSignIn).mockClear();
  server.use(...emptyDay);
});

describe("a Pending User", () => {
  beforeEach(() => {
    server.use(signedInAs("pending"));
  });

  it("sees only the waiting screen", async () => {
    renderAt("/meals");

    expect(await pendingHeading()).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /^Meals on/ }),
    ).not.toBeInTheDocument();
    // The waiting screen replaces the whole route tree, bar included (ADR 0031).
    expect(
      screen.queryByRole("navigation", { name: "Tabs" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign out" })).toHaveAttribute(
      "href",
      "/oauth2/sign_out",
    );
  });

  it("shows which account is signed in", async () => {
    renderAt("/meals");
    await pendingHeading();

    expect(
      screen.getByText("Signed in as owner@example.test"),
    ).toBeInTheDocument();
  });

  it("shows no account line when the email is unknown", async () => {
    server.use(signedInAs("pending", { email: null }));
    renderAt("/meals");
    await pendingHeading();

    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
  });

  it("stays on the waiting screen when checking before approval", async () => {
    renderAt("/meals");
    await userEvent.click(
      await screen.findByRole("button", { name: "Check again" }),
    );

    expect(
      await screen.findByRole("button", { name: "Check again" }),
    ).toBeEnabled();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Waiting for approval",
    );
  });

  it("opens the app at the same link after approval", async () => {
    renderAt("/meals?day=2026-11-02");
    await pendingHeading();

    server.use(signedInAs("member"));
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));

    expect(
      await screen.findByRole("heading", { name: "Meals on 2026-11-02" }),
    ).toBeInTheDocument();
  });
});

describe("a new identity while Sign-up is closed", () => {
  const signupClosed = http.get("*/api/me", () =>
    HttpResponse.json(
      {
        type: "urn:health-tracker:problem:signup-closed",
        title: "Forbidden",
        status: 403,
        detail: "Sign-up is closed.",
      },
      { status: 403 },
    ),
  );

  it("sees only the closed screen, with Sign out and no retry", async () => {
    server.use(signupClosed);
    renderAt("/meals");

    expect(
      await screen.findByRole("heading", { name: "Sign-up is closed" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign out" })).toHaveAttribute(
      "href",
      "/oauth2/sign_out",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /^Meals on/ }),
    ).not.toBeInTheDocument();
  });
});

describe("the signed-in check", () => {
  it("shows the failure and recovers on Try again", async () => {
    server.use(
      http.get("*/api/me", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Service Unavailable",
            status: 503,
          },
          { status: 503 },
        ),
      ),
    );
    // Retries are shouldRetry's own test; here they would only add 3 s of backoff.
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    renderAt("/meals", client);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Service Unavailable",
    );

    server.use(signedInAs("member"));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: /^Meals on/ }),
    ).toBeInTheDocument();
  });
});

describe("a 401", () => {
  it("on load reloads the page into sign-in", async () => {
    server.use(http.get("*/api/me", unauthorized));
    renderAt("/meals");

    await vi.waitFor(() => {
      expect(reloadIntoSignIn).toHaveBeenCalled();
    });
  });

  it("from any later call reloads the page into sign-in", async () => {
    server.use(signedInAs("member"), http.get("*/api/v1/meals", unauthorized));
    renderAt("/meals");

    await vi.waitFor(() => {
      expect(reloadIntoSignIn).toHaveBeenCalled();
    });
  });
});

describe("the shell", () => {
  beforeEach(() => {
    server.use(signedInAs("member"));
  });

  it("starts on the Meals window, viewing today", async () => {
    renderAt("/");

    expect(
      await screen.findByRole("heading", {
        name: `Meals on ${toDay(new Date())}`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("url")).toHaveTextContent("/meals");
  });

  it("opens History from the bar", async () => {
    renderAt("/meals");

    await userEvent.click(await findTab("History"));

    expect(
      await screen.findByRole("heading", { level: 1, name: "History" }),
    ).toBeInTheDocument();
    expect(tab("History")).toHaveAttribute("aria-current", "page");
    expect(tab("Home")).not.toHaveAttribute("aria-current");
  });

  it("orders the bar Home, History, Visuals, Profile", async () => {
    renderAt("/meals");

    const nav = await screen.findByRole("navigation", { name: "Tabs" });

    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Home", "History", "Visuals", "Profile"]);
  });

  it("opens Visuals from the bar", async () => {
    renderAt("/meals");

    await userEvent.click(await findTab("Visuals"));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Visuals" }),
    ).toBeInTheDocument();
    expect(tab("Visuals")).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("url")).toHaveTextContent(/^\/visuals$/);
  });

  it("opens Profile from the bar", async () => {
    renderAt("/meals");

    await userEvent.click(await findTab("Profile"));

    expect(
      await screen.findByRole("heading", { name: "Profile" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("url")).toHaveTextContent("/profile");
  });

  it("sends the old /dashboards to /visuals, query included", async () => {
    renderAt("/dashboards?tab=meals&range=90d");

    expect(await findTab("Visuals")).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("url")).toHaveTextContent(
      "/visuals?tab=meals&range=90d",
    );
  });

  // ADR 0033's redirect table, one row each, from both of Search's paths.
  it.each(
    ["/search", "/history/search"].flatMap((path) => [
      [
        `${path}?what=food&id=f1&name=Chicken+breast&range=7d`,
        "/history?q=Chicken+breast",
      ],
      // Search could pick more than Foods. Anything else opens plain History.
      [`${path}?what=other&id=e1&name=Old+pick&view=days`, "/history"],
      [`${path}?what=food&range=7d`, "/history"],
    ]),
  )("translates the old Search URL %s to %s", async (from, to) => {
    renderAt(from);

    expect(await findTab("History")).toHaveAttribute("aria-current", "page");
    // Exact, not a substring: "/history" must not also pass for a longer URL.
    expect(screen.getByLabelText("url").textContent).toBe(to);
  });

  it("returns each tab to where it was left, and resets it on a second tap", async () => {
    renderAt("/meals?day=2026-11-02");
    await screen.findByRole("heading", { name: "Meals on 2026-11-02" });

    await userEvent.click(tab("History"));
    await screen.findByRole("heading", { level: 1, name: "History" });
    await userEvent.click(tab("Home"));

    expect(
      await screen.findByRole("heading", { name: "Meals on 2026-11-02" }),
    ).toBeInTheDocument();

    // A second tap resets to the root: the Meals window, viewing today.
    await userEvent.click(tab("Home"));

    expect(
      await screen.findByRole("heading", {
        name: `Meals on ${toDay(new Date())}`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("url")).toHaveTextContent(/^\/meals$/);
  });

  it("returns Visuals to its Range, apart from History's", async () => {
    renderAt("/visuals");

    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Range" }),
      "90 days",
    );
    await userEvent.click(tab("History"));

    // Each tab keeps its own Range (ADR 0044).
    expect(await screen.findByRole("combobox", { name: "Range" })).toHaveValue(
      "30d",
    );

    await userEvent.click(tab("Visuals"));

    expect(screen.getByLabelText("url")).toHaveTextContent(
      /^\/visuals\?range=90d$/,
    );
  });

  // The browser reads the status bar's color from a <meta> tag, which cannot use the
  // tokens itself. jsdom loads no stylesheet, so the test sets the two it needs.
  it("keeps the phone's status bar the color of the open tab's panel", async () => {
    const root = document.documentElement;
    root.style.setProperty("--color-food-panel", "green");
    root.style.setProperty("--color-profile-panel", "brown");
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
    onTestFinished(() => {
      meta.remove();
      root.removeAttribute("style");
    });
    renderAt("/history");

    await findTab("History");
    expect(meta.content).toBe("green");

    await userEvent.click(tab("Profile"));
    expect(meta.content).toBe("brown");

    await userEvent.click(tab("Visuals"));
    expect(meta.content).toBe("green");
  });

  it.each([
    ["/meals", "food"],
    ["/history", "food"],
    ["/visuals", "food"],
    ["/profile", "profile"],
    ["/profile/foods", "profile"],
    ["/profile/restaurants", "profile"],
    ["/no-such-page", "profile"],
  ] as const)("draws %s's panel and bar in %s", async (path, tone) => {
    renderAt(path);

    await screen.findByRole("navigation", { name: "Tabs" });
    // Home has no color until its Day has loaded.
    await waitFor(() => {
      expectPanelAndBar(tone);
    });
  });

  describe("on Home", () => {
    const FOOD_DAY = "2026-11-02";
    const RESTAURANT_DAY = "2026-11-03";

    // Holds each GET /days until the test lets it answer.
    function holdDayTotals() {
      const waiting: (() => void)[] = [];
      const asked: string[] = [];
      server.use(
        http.get("*/api/v1/days", async ({ request }) => {
          asked.push(new URL(request.url).searchParams.get("from") ?? "");
          await new Promise<void>((resolve) => waiting.push(resolve));
          // No response: the next handler, the fake API's, answers.
        }),
      );
      return {
        asked,
        release: async () => {
          await waitFor(() => {
            expect(waiting).not.toHaveLength(0);
          });
          waiting.splice(0).forEach((resolve) => {
            resolve();
          });
        },
      };
    }

    beforeEach(() => {
      server.use(
        ...fakeMealApi([
          aMeal({ id: "a", day: FOOD_DAY }),
          aRestaurantMeal([cafe], { id: "b", day: RESTAURANT_DAY }),
        ]).handlers,
      );
    });

    it("has no color on a cold start, then goes straight to pink on a Restaurant Day", async () => {
      const totals = holdDayTotals();
      renderAt(`/meals?day=${RESTAURANT_DAY}`);

      await screen.findByRole("article", { name: "Meal" });
      expectPanelAndBar("unknown");

      await totals.release();
      expect(await screen.findByText("Cheat day")).toBeInTheDocument();
      expectPanelAndBar("restaurant");
      // The panel's numbers and the bar's color share one request.
      expect(totals.asked).toEqual([RESTAURANT_DAY]);
    });

    it("keeps the last Day's color until the next Day's total arrives", async () => {
      const totals = holdDayTotals();
      renderAt(`/meals?day=${FOOD_DAY}`);
      await findTab("Home");
      await totals.release();
      await waitFor(() => {
        expectPanelAndBar("food");
      });

      await userEvent.click(screen.getByRole("button", { name: "Next Day" }));
      await screen.findByText("Corner Cafe");
      expectPanelAndBar("food");

      await totals.release();
      expect(await screen.findByText("Cheat day")).toBeInTheDocument();
      expectPanelAndBar("restaurant");

      // Already in the cache, so it is right at once.
      await userEvent.click(
        screen.getByRole("button", { name: "Previous Day" }),
      );
      expectPanelAndBar("food");
    });

    it("goes green when the total cannot be loaded", async () => {
      server.use(
        http.get("*/api/v1/days", () =>
          HttpResponse.json(
            { title: "Unprocessable Content", status: 422 },
            { status: 422 },
          ),
        ),
      );
      renderAt(`/meals?day=${RESTAURANT_DAY}`);

      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expectPanelAndBar("food");
    });
  });

  it("shows Problem Details when the API refuses a call", async () => {
    server.use(
      http.get("*/api/v1/meals", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unprocessable Content",
            status: 422,
            detail: "The request is not valid.",
            errors: [{ field: "limit", message: "Too large." }],
          },
          { status: 422 },
        ),
      ),
    );
    renderAt("/meals");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The request is not valid.");
    expect(alert).toHaveTextContent("limit: Too large.");
  });

  it("shows not found on an unknown path, with the bar and no tab active", async () => {
    renderAt("/no-such-page");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    for (const name of ["History", "Home", "Profile"]) {
      expect(tab(name)).not.toHaveAttribute("aria-current");
    }
  });
});
