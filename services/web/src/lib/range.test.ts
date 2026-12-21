import { describe, expect, it } from "vitest";

import { parseRange, rangeStart, toRangeParams } from "./range";

const parse = (search: string) => parseRange(new URLSearchParams(search));

describe("the Range in the URL", () => {
  it.each(["", "tab=meals&id=e1&name=Old", "range=2w"])(
    "opens %j on 30 days",
    (search) => {
      expect(parse(search)).toBe("30d");
    },
  );

  it.each(["", "range=7d", "range=1y", "range=all"])(
    "round-trips %j",
    (search) => {
      expect(toRangeParams(parse(search)).toString()).toBe(search);
    },
  );
});

describe("rangeStart", () => {
  it("counts today as one of the Days", () => {
    expect(rangeStart("7d", "2026-11-15")).toBe("2026-11-09");
    expect(rangeStart("30d", "2026-11-15")).toBe("2026-10-17");
    expect(rangeStart("60d", "2026-11-15")).toBe("2026-09-17");
    expect(rangeStart("90d", "2026-11-15")).toBe("2026-08-18");
    expect(rangeStart("1y", "2026-11-15")).toBe("2025-11-16");
  });

  it("has no start for all of history", () => {
    expect(rangeStart("all", "2026-11-15")).toBeNull();
  });
});
