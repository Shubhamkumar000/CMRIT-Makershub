import { describe, expect, it } from "vitest";
import { toggleSlot } from "./selection";

describe("toggleSlot", () => {
  it("starts, extends either way, and shrinks from the ends", () => {
    let selected = toggleSlot([], "13:00");
    expect(selected).toEqual(["13:00"]);
    selected = toggleSlot(selected, "14:00");
    expect(selected).toEqual(["13:00", "14:00"]);
    selected = toggleSlot(selected, "11:20");
    expect(selected).toEqual(["11:20", "13:00", "14:00"]);
    selected = toggleSlot(selected, "11:20");
    expect(selected).toEqual(["13:00", "14:00"]);
    selected = toggleSlot(selected, "14:00");
    expect(selected).toEqual(["13:00"]);
    expect(toggleSlot(selected, "13:00")).toEqual([]);
  });

  it("starts over on a slot away from the run, or in its middle", () => {
    expect(toggleSlot(["08:00", "09:00"], "15:00")).toEqual(["15:00"]);
    expect(toggleSlot(["13:00", "14:00", "15:00"], "14:00")).toEqual(["14:00"]);
  });
});
