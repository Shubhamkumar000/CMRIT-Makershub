import type { MentorView } from "@makershub/shared";
import { describe, expect, it } from "vitest";
import { basicMatches, conceptsOf } from "./matching.js";

const mentor = (id: string, expertise: string[], bio = "", pastWork = ""): MentorView =>
  ({ id, name: id, expertise, bio, pastWork, hasSpace: true }) as unknown as MentorView;

describe("concepts", () => {
  it("treats related words as the same need", () => {
    expect([...conceptsOf("We need help raising money from investors")]).toContain("fundraising and finance");
    expect([...conceptsOf("VC funding")]).toContain("fundraising and finance");
    expect([...conceptsOf("embedded sensors on a PCB")]).toContain("IoT and embedded systems");
    expect([...conceptsOf("Machine learning for crop disease")]).toEqual(
      expect.arrayContaining(["AI and machine learning", "agriculture"]),
    );
    expect(conceptsOf("ai").has("AI and machine learning")).toBe(true);
    // Whole words only: "maintain" is not "ai", "capital" alone is not a field.
    expect(conceptsOf("We maintain the capital").size).toBe(0);
  });
});

describe("mentor suggestions without AI", () => {
  const mentors = [
    mentor("iot", ["IoT", "Embedded systems"]),
    mentor("money", ["Fundraising", "Startup finance"]),
    mentor("design", ["UX design"], "", "Designed apps for farmers"),
    mentor("busy", ["Fundraising"]),
  ];
  mentors[3]!.hasSpace = false;

  it("ranks what the founders asked for above what the startup does, and skips mentors without space", () => {
    const matches = basicMatches(
      { needs: "We want help talking to investors", context: "IoT sensors for agriculture" },
      mentors,
    );
    expect(matches.map((m) => m.mentorId)).toEqual(["money", "iot", "design"]);
    expect(matches[0]!.reason).toBe("Expert in fundraising and finance, which you asked for.");
    expect(matches[1]!.reason).toMatch(/fits what you're building/);
    expect(matches.find((m) => m.mentorId === "busy")).toBeUndefined();
  });

  it("suggests nobody it can't justify", () => {
    expect(basicMatches({ needs: "", context: "A bakery" }, mentors)).toEqual([]);
  });
});
