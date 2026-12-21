import { describe, expect, it } from "vitest";

import { niceTicks } from "./scale";

describe("niceTicks", () => {
  it("covers the values with round steps from zero, not the values' own odd spacing", () => {
    expect(niceTicks([1900, 2600, 5000])).toEqual([0, 2000, 4000, 6000]);
  });

  it("opens room under all zeros", () => {
    expect(niceTicks([0])).toEqual([-1, -0.75, -0.5, -0.25, 0]);
  });

  it("keeps fractional steps exact", () => {
    expect(niceTicks([0.3, 0.8])).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });

  it("has an axis even with nothing to plot", () => {
    expect(niceTicks([])).toEqual([0, 1]);
  });
});
