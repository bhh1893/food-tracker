import { describe, expect, it } from "vitest";

import {
  parseHistory,
  toHistoryParams,
  type HistoryQuery,
} from "./historyQuery";

const parse = (search: string) => parseHistory(new URLSearchParams(search));

describe("History in the URL", () => {
  it("defaults to 30 days, with no filter", () => {
    expect(parse("")).toEqual({ range: "30d", q: "", category: null });
  });

  it("reads each choice", () => {
    expect(parse("range=1y&q=chicken&category=boba")).toEqual({
      range: "1y",
      q: "chicken",
      category: "boba",
    });
  });

  it("opens a link from before drinks was renamed boba on Boba", () => {
    expect(parse("category=drinks").category).toBe("boba");
  });

  it("falls back field by field on a hand-edited URL", () => {
    expect(parse("range=2w&q=soup&category=brunch")).toEqual({
      range: "30d",
      q: "soup",
      category: null,
    });
  });

  it("ignores the params of screens since removed (ADR 0044, ADR 0047)", () => {
    const old = "tab=old&id=e1&name=Old+pick&range=90d&q=soup&dash=open";
    expect(toHistoryParams(parse(old)).toString()).toBe("range=90d&q=soup");
  });

  it("trims the filter, so a blank one is no filter", () => {
    expect(parse("q=+chicken+").q).toBe("chicken");
    expect(parse("q=+++").q).toBe("");
  });

  it("writes only what the reader would not infer", () => {
    const plain: HistoryQuery = { range: "30d", q: "", category: null };
    expect(toHistoryParams(plain).toString()).toBe("");
    expect(
      toHistoryParams({
        range: "all",
        q: "BBQ & chicken",
        category: "dessert",
      }).toString(),
    ).toBe("range=all&q=BBQ+%26+chicken&category=dessert");
  });

  it.each([
    "",
    "range=90d",
    "q=C%2B%2B",
    "category=ate_out",
    "range=7d&q=chicken",
  ])("round-trips %j", (search) => {
    const query = parse(search);
    expect(parse(toHistoryParams(query).toString())).toEqual(query);
  });
});
