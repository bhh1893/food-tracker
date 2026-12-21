import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Problem } from "../api/client";
import { server } from "../test-server";
import { CatalogComboBox } from "./CatalogComboBox";
import { foodCatalog, type CatalogItem, type CatalogRef } from "./catalogs";
import { renderAt } from "../test-render";

const chicken: CatalogRef = {
  id: "0190a000-0000-7000-8000-000000000001",
  name: "Chicken Breast",
  archived: false,
};
const oats: CatalogRef = {
  id: "0190a000-0000-7000-8000-000000000002",
  name: "Oats",
  archived: false,
};

const onChange = vi.fn<(item: CatalogItem | null) => void>();

function Harness({ initial = null }: { initial?: CatalogItem | null }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CatalogComboBox
        catalog={foodCatalog}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
      <p>Picked: {value?.name ?? "nothing"}</p>
    </>
  );
}

const input = () => screen.getByRole("combobox", { name: "Food" });

function conflict(problem: Partial<Problem>) {
  return HttpResponse.json(
    { title: "Conflict", status: 409, ...problem },
    { status: 409 },
  );
}

// Every q the box searched for, in order.
let queries: string[];

beforeEach(() => {
  onChange.mockReset();
  queries = [];
  server.use(
    http.get("*/api/v1/foods", ({ request }) => {
      const q = new URL(request.url).searchParams.get("q") ?? "";
      queries.push(q);
      return HttpResponse.json(
        [chicken, oats].filter(({ name }) =>
          name.toLowerCase().includes(q.toLowerCase()),
        ),
      );
    }),
  );
});

describe("CatalogComboBox", () => {
  it("lists recents on focus, from an empty q", async () => {
    renderAt("/", <Harness />);

    await userEvent.click(input());

    expect(
      await screen.findByRole("option", { name: "Chicken Breast" }),
    ).toBeInTheDocument();
    expect(queries).toEqual([""]);
  });

  it("searches for what was typed, once", async () => {
    renderAt("/", <Harness />);
    await userEvent.click(input());
    await screen.findByRole("option", { name: "Oats" });

    await userEvent.type(input(), "chi");

    // Waits on the request itself, not on Oats leaving the list: the list
    // empties as soon as the debounced q changes, before the request lands.
    // Whether "b" was searched first depends on how fast this machine types;
    // useDebouncedValue.test.ts checks the skipping with a fake clock.
    await waitFor(() => {
      expect(queries.at(-1)).toBe("chi");
    });
    expect(queries.filter((q) => q === "chi")).toHaveLength(1);
  });

  it("says nothing while a search runs", async () => {
    server.use(
      http.get("*/api/v1/foods", async () => {
        await delay("infinite");
        return HttpResponse.json([]);
      }),
    );
    renderAt("/", <Harness />);

    await userEvent.type(input(), "zz");

    expect(screen.queryByText(/Searching/)).not.toBeInTheDocument();
    // Only the offer to create, which needs no answer from the server.
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual(['+ Create "zz"']);
  });

  it("has no Clear button while empty, and no menu toggle", async () => {
    renderAt("/", <Harness />);

    await userEvent.click(input());

    expect(
      screen.queryByRole("button", { name: "Clear" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Show suggestions" }),
    ).not.toBeInTheDocument();
  });

  it("clears the text and un-picks the item with the ×", async () => {
    renderAt("/", <Harness initial={oats} />);

    await userEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(input()).toHaveValue("");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByText("Picked: nothing")).toBeInTheDocument();
  });

  it("keeps the server's fuzzy matches the text does not contain", async () => {
    server.use(http.get("*/api/v1/foods", () => HttpResponse.json([chicken])));
    renderAt("/", <Harness />);

    await userEvent.type(input(), "chikcen");

    expect(
      await screen.findByRole("option", { name: "Chicken Breast" }),
    ).toBeInTheDocument();
  });

  it("ignores a slow answer for older text", async () => {
    server.use(
      http.get("*/api/v1/foods", async ({ request }) => {
        const q = new URL(request.url).searchParams.get("q");
        if (q === "o") {
          await delay(300);
          return HttpResponse.json([chicken]);
        }
        return HttpResponse.json(q === "" ? [] : [oats]);
      }),
    );
    renderAt("/", <Harness />);

    await userEvent.type(input(), "o");
    await new Promise((resolve) => setTimeout(resolve, 200));
    await userEvent.type(input(), "a");
    await screen.findByRole("option", { name: "Oats" });
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(
      screen.queryByRole("option", { name: "Chicken Breast" }),
    ).not.toBeInTheDocument();
  });

  it("picks a suggestion", async () => {
    renderAt("/", <Harness />);
    await userEvent.click(input());

    await userEvent.click(await screen.findByRole("option", { name: "Oats" }));

    expect(screen.getByText("Picked: Oats")).toBeInTheDocument();
    expect(input()).toHaveValue("Oats");
  });

  it("un-picks when the text is edited", async () => {
    renderAt("/", <Harness initial={oats} />);

    await userEvent.type(input(), "s");

    expect(screen.getByText("Picked: nothing")).toBeInTheDocument();
    expect(input()).toHaveValue("Oatss");
  });

  it("replaces one pick with another", async () => {
    renderAt("/", <Harness initial={oats} />);
    await userEvent.click(input());

    await userEvent.click(
      await screen.findByRole("option", { name: "Chicken Breast" }),
    );

    expect(screen.getByText("Picked: Chicken Breast")).toBeInTheDocument();
    expect(input()).toHaveValue("Chicken Breast");
  });

  it("un-picks when the text becomes another listed name", async () => {
    renderAt("/", <Harness initial={oats} />);

    await userEvent.clear(input());
    await userEvent.type(input(), "Chicken Breast");

    expect(screen.getByText("Picked: nothing")).toBeInTheDocument();
  });

  describe("creating", () => {
    const createRow = (name: string) =>
      screen.findByRole("option", { name: `+ Create "${name}"` });

    it("creates through the trailing row and picks the result", async () => {
      const names: unknown[] = [];
      server.use(
        http.put("*/api/v1/foods/:id", async ({ request, params }) => {
          const body = (await request.json()) as { name: string };
          names.push(body);
          return HttpResponse.json(
            { id: params.id, name: body.name, archived: false },
            { status: 201 },
          );
        }),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "Waffles");
      await userEvent.click(await createRow("Waffles"));

      expect(await screen.findByText("Picked: Waffles")).toBeInTheDocument();
      expect(names).toEqual([{ name: "Waffles", allow_similar: false }]);
    });

    it("offers no create row for a name already listed", async () => {
      renderAt("/", <Harness />);

      await userEvent.type(input(), "oats");

      await screen.findByRole("option", { name: "Oats" });
      await waitFor(() => {
        expect(
          screen.queryByRole("option", { name: /Create/ }),
        ).not.toBeInTheDocument();
      });
    });

    it("asks before creating a near-duplicate, and can use the match", async () => {
      server.use(
        http.put("*/api/v1/foods/:id", () =>
          conflict({
            type: "urn:health-tracker:problem:near-duplicate",
            similar: [chicken],
          }),
        ),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "Chicken Breas");
      server.use(http.get("*/api/v1/foods", () => HttpResponse.json([])));
      await userEvent.clear(input());
      await userEvent.type(input(), "Chiken Breast");
      await userEvent.click(await createRow("Chiken Breast"));

      expect(
        await screen.findByRole("heading", { name: "Did you mean?" }),
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "Use Chicken Breast" }),
      );

      expect(
        await screen.findByText("Picked: Chicken Breast"),
      ).toBeInTheDocument();
    });

    it("creates anyway under the same id, with allow_similar", async () => {
      const calls: { id: unknown; allow_similar: boolean }[] = [];
      server.use(
        http.get("*/api/v1/foods", () => HttpResponse.json([])),
        http.put("*/api/v1/foods/:id", async ({ request, params }) => {
          const body = (await request.json()) as {
            name: string;
            allow_similar: boolean;
          };
          calls.push({ id: params.id, allow_similar: body.allow_similar });
          if (!body.allow_similar) {
            return conflict({
              type: "urn:health-tracker:problem:near-duplicate",
              similar: [chicken],
            });
          }
          return HttpResponse.json(
            { id: params.id, name: body.name, archived: false },
            { status: 201 },
          );
        }),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "Chicken Breast 2");
      await userEvent.click(await createRow("Chicken Breast 2"));
      await userEvent.click(
        await screen.findByRole("button", {
          name: 'Create "Chicken Breast 2" anyway',
        }),
      );

      expect(
        await screen.findByText("Picked: Chicken Breast 2"),
      ).toBeInTheDocument();
      expect(calls.map(({ allow_similar }) => allow_similar)).toEqual([
        false,
        true,
      ]);
      expect(calls[0]?.id).toBe(calls[1]?.id);
    });

    it("uses an exact match without asking", async () => {
      server.use(
        http.get("*/api/v1/foods", () => HttpResponse.json([])),
        http.put("*/api/v1/foods/:id", () =>
          conflict({
            type: "urn:health-tracker:problem:exact-duplicate",
            existing: chicken,
          }),
        ),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "chicken breast");
      await userEvent.click(await createRow("chicken breast"));

      expect(
        await screen.findByText("Picked: Chicken Breast"),
      ).toBeInTheDocument();
    });

    it("offers to unarchive an archived exact match", async () => {
      const archived = { ...chicken, archived: true };
      server.use(
        http.get("*/api/v1/foods", () => HttpResponse.json([])),
        http.put("*/api/v1/foods/:id", () =>
          conflict({
            type: "urn:health-tracker:problem:exact-duplicate",
            existing: archived,
          }),
        ),
        http.patch("*/api/v1/foods/:id", () => HttpResponse.json(chicken)),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "chicken breast");
      await userEvent.click(await createRow("chicken breast"));
      await userEvent.click(
        await screen.findByRole("button", { name: "Unarchive Chicken Breast" }),
      );

      expect(
        await screen.findByText("Picked: Chicken Breast"),
      ).toBeInTheDocument();
    });

    it("shows a failed create", async () => {
      server.use(
        http.get("*/api/v1/foods", () => HttpResponse.json([])),
        http.put("*/api/v1/foods/:id", async () => {
          // A real round trip: the menu closes while the request is pending.
          await delay(20);
          return HttpResponse.json(
            { title: "Unprocessable Content", status: 422 },
            { status: 422 },
          );
        }),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "Rice");
      await userEvent.click(await createRow("Rice"));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Unprocessable Content",
      );
      expect(input()).toHaveValue("Rice");
    });

    it("clears a failed create once something is picked", async () => {
      server.use(
        http.put("*/api/v1/foods/:id", async () => {
          await delay(20);
          return HttpResponse.json(
            { title: "Unprocessable Content", status: 422 },
            { status: 422 },
          );
        }),
      );
      renderAt("/", <Harness />);

      await userEvent.type(input(), "Oa");
      await userEvent.click(await createRow("Oa"));
      await screen.findByRole("alert");
      await userEvent.type(input(), "t");
      // Until the "Oat" search lands, the Oats on screen is the "Oa" one,
      // about to be replaced: a click then lands on a row already gone.
      await waitFor(() => {
        expect(queries.at(-1)).toBe("Oat");
      });
      await userEvent.click(
        await screen.findByRole("option", { name: "Oats" }),
      );

      expect(await screen.findByText("Picked: Oats")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
