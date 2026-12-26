import { describe, expect, it } from "vitest";
import { decideRecommendationSchema, guessFaultType, repairEstimatesSchema } from "./recommendations.js";

describe("guessing what kind of thing broke", () => {
  it("recognises common makerspace items", () => {
    expect(guessFaultType("Epson projector", "AV")).toBe("PROJECTOR");
    expect(guessFaultType("Prusa i3", "3D printers")).toBe("MACHINE");
    expect(guessFaultType("Laser cutter")).toBe("MACHINE");
    expect(guessFaultType("Board room AC", "HVAC", "The air conditioner blows warm air")).toBe("HVAC");
    expect(guessFaultType("Tube light flickering")).toBe("LIGHTING");
    expect(guessFaultType("Wi-Fi keeps dropping")).toBe("NETWORK");
    expect(guessFaultType("Something odd")).toBe("OTHER");
  });

  it("matches whole words only", () => {
    // "warm" contains "arm", "board" contains "oard": neither is a robot arm or a door.
    expect(guessFaultType("warm air from the board")).toBe("OTHER");
  });
});

describe("request shapes", () => {
  it("needs a target to move to, and accepts one estimate at a time", () => {
    expect(decideRecommendationSchema.safeParse({ action: "move" }).success).toBe(false);
    expect(decideRecommendationSchema.safeParse({ action: "move", targetId: "abc" }).success).toBe(true);
    expect(repairEstimatesSchema.safeParse({ typicalHours: { HVAC: 5 } }).success).toBe(true);
    expect(repairEstimatesSchema.safeParse({ typicalHours: { HVAC: 0 } }).success).toBe(false);
  });
});
