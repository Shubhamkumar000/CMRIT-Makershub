import { describe, expect, it } from "vitest";
import { answersSchema, APPLICATION_FORMS, answerFileUrls, fieldLabelOf } from "./application-forms.js";
import { submitApplicationSchema } from "./applications.js";
import { createMeetingSchema } from "./meetings.js";
import { mentorSchema } from "./mentors.js";
import {
  budgetEntrySchema,
  connectRequestSchema,
  feedReadinessProblems,
  founderTagOf,
  progressUpdateSchema,
  startupProfileSchema,
  weekStartOf,
} from "./startups.js";

const firstError = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error!.issues[0]!.message;

const minimalIdea = () => ({
  ideaBasics: {
    title: "Smart compost bin",
    elevatorPitch: "A bin that tells you when compost is ready",
    problemStatement: "Home composting fails because people cannot tell when it is ready.",
    targetAudience: "Apartment dwellers in Bengaluru",
  },
  solutionDetails: { ideaDetails: "Sensors for moisture and temperature, with a phone app." },
  teamCollaboration: { teamType: "Solo" },
  interestCommitment: { hoursPerWeek: "10" },
  supportNeeded: { supportOptions: ["Mentorship", "Tech help"] },
  finalFilter: { whySelect: "I have built two prototypes already." },
});

describe("application answers", () => {
  it("accepts a minimal idea application and normalises values", () => {
    const parsed = answersSchema("idea").parse({ ...minimalIdea(), unknownSection: { x: 1 } });
    expect(parsed.interestCommitment).toEqual({ hoursPerWeek: 10 });
    expect(parsed).not.toHaveProperty("unknownSection");
  });

  it("names the missing required field", () => {
    const answers = minimalIdea();
    answers.ideaBasics.title = "  ";
    expect(firstError(answersSchema("idea").safeParse(answers))).toBe('"Idea title" is required');
    const noSupport = { ...minimalIdea(), supportNeeded: { supportOptions: [] } };
    expect(firstError(answersSchema("idea").safeParse(noSupport))).toBe(
      'Choose an option for "What help do you need from the incubation centre?"',
    );
  });

  it("rejects options that are not offered and over-long text", () => {
    const bad = { ...minimalIdea(), teamCollaboration: { teamType: "Club" } };
    expect(firstError(answersSchema("idea").safeParse(bad))).toBe("Choose an option for Solo or team?");
    const long = minimalIdea();
    long.ideaBasics.title = "x".repeat(81);
    expect(firstError(answersSchema("idea").safeParse(long))).toBe("Idea title must be at most 80 characters");
  });

  it("drops answers to questions that are hidden", () => {
    const answers = { ...minimalIdea(), validationLight: { talkedToUsers: "No", talkedToUsersInsights: "stale" } };
    expect(answersSchema("idea").parse(answers).validationLight).toEqual({ talkedToUsers: "No" });
  });

  it("lists uploaded files and labels answer keys", () => {
    const answers = {
      productStage: { screenshots: ["https://a/1.png"] },
      startupBasics: { pitchDeck: "https://a/d.pdf" },
    };
    expect(answerFileUrls("startup", answers).sort()).toEqual(["https://a/1.png", "https://a/d.pdf"]);
    expect(fieldLabelOf("startup", "startupBasics.name")).toBe("Startup basics › Startup name");
    expect(fieldLabelOf("startup", "nope.name")).toBeNull();
  });

  it("requires consent and a known track to submit", () => {
    expect(firstError(submitApplicationSchema.safeParse({ track: "idea", answers: minimalIdea() }))).toBe(
      "Please confirm before submitting",
    );
    expect(submitApplicationSchema.safeParse({ track: "idea", answers: minimalIdea(), consent: true }).success).toBe(
      true,
    );
    expect(firstError(submitApplicationSchema.safeParse({ track: "x", answers: {}, consent: true }))).toBe(
      "Choose a startup or an idea application",
    );
  });

  it("keeps every field key unique within its section", () => {
    for (const form of Object.values(APPLICATION_FORMS)) {
      for (const section of form.sections) {
        const keys = section.fields.map((f) => f.key);
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });
});

describe("startup profile and feed", () => {
  const video = { kind: "video", url: "https://res.cloudinary.com/x/video/upload/a.mp4" };
  const image = { kind: "image", url: "https://res.cloudinary.com/x/image/upload/a.jpg" };

  it("needs a pitch video first, a tagline and an about text before going on the feed", () => {
    const profile = startupProfileSchema.parse({ name: "Compostly", media: [image, video] });
    expect(feedReadinessProblems(profile)).toHaveLength(3);
    const ready = startupProfileSchema.parse({
      name: "Compostly",
      tagline: "Compost, without guesswork",
      about: "We make home composting reliable with cheap sensors and a friendly app.",
      media: [video, image],
    });
    expect(feedReadinessProblems(ready)).toEqual([]);
  });

  it("caps media at ten items", () => {
    const media = Array.from({ length: 11 }, () => image);
    expect(firstError(startupProfileSchema.safeParse({ name: "X Labs", media }))).toBe(
      "Add at most 10 photos and videos",
    );
  });

  it("tags founders from their account", () => {
    expect(founderTagOf({ accountType: "student" })).toBe("Student · CMRIT");
    expect(founderTagOf({ accountType: "faculty" })).toBe("Faculty · CMRIT");
    expect(founderTagOf({ accountType: "visitor", institution: "RVCE" })).toBe("RVCE");
    expect(founderTagOf({ accountType: "visitor", institution: "" })).toBe("Independent");
  });

  it("validates connect requests", () => {
    const body = {
      message: "Love this, I would like to help with hardware.",
      wantsToJoin: true,
      wantsToMentor: false,
      name: "Ravi",
      institution: "Bosch",
      designation: "Engineer",
      place: "Bengaluru",
      phone: "+91 98765 43210",
      email: "ravi@example.com",
    };
    expect(connectRequestSchema.safeParse(body).success).toBe(true);
    expect(firstError(connectRequestSchema.safeParse({ ...body, message: "hi" }))).toBe("Write at least 10 characters");
    expect(firstError(connectRequestSchema.safeParse({ ...body, phone: "abc" }))).toBe("Enter a valid phone number");
  });
});

describe("progress, budget, meetings, mentors", () => {
  it("finds the Monday of a week", () => {
    expect(weekStartOf("2026-12-26")).toBe("2026-12-21"); // Saturday
    expect(weekStartOf("2026-12-21")).toBe("2026-12-21"); // Monday
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21"); // Sunday
  });

  it("only accepts a Monday for a weekly update", () => {
    const weekly = { type: "weekly", period: "2026-12-22", done: "Built the sensor board", next: "Test it" };
    expect(firstError(progressUpdateSchema.safeParse(weekly))).toBe("Choose a week");
    expect(progressUpdateSchema.safeParse({ ...weekly, period: "2026-12-21" }).success).toBe(true);
  });

  it("matches budget categories to the direction of money", () => {
    const entry = { kind: "inflow", amount: 50000, date: "2026-12-01", title: "KSUM grant", category: "Grant" };
    expect(budgetEntrySchema.safeParse(entry).success).toBe(true);
    expect(firstError(budgetEntrySchema.safeParse({ ...entry, category: "Marketing" }))).toBe("Choose a category");
    expect(firstError(budgetEntrySchema.safeParse({ ...entry, amount: 10.5 }))).toBe("Use whole rupees");
  });

  it("needs a place for in-person meetings and a full https link", () => {
    const meeting = {
      title: "Weekly sync",
      scheduledAt: "2026-12-28T16:00:00+05:30",
      participants: ["admin"],
    };
    expect(createMeetingSchema.safeParse(meeting).success).toBe(true);
    expect(firstError(createMeetingSchema.safeParse({ ...meeting, mode: "in_person" }))).toBe(
      "Say where you will meet",
    );
    expect(firstError(createMeetingSchema.safeParse({ ...meeting, link: "meet.google.com/abc" }))).toBe(
      "Paste the full meeting link, starting with https://",
    );
  });

  it("normalises mentor emails and expertise", () => {
    const mentor = mentorSchema.parse({
      name: "Dr. Kavya",
      email: " Kavya@CMRIT.ac.in ",
      designation: "Professor",
      expertise: ["IoT", "IoT", "Agritech"],
    });
    expect(mentor.email).toBe("kavya@cmrit.ac.in");
    expect(mentor.expertise).toEqual(["IoT", "Agritech"]);
  });
});

describe("update schemas", () => {
  it("change only the fields sent", async () => {
    const { updateMentorSchema } = await import("./mentors.js");
    const { updateMeetingSchema } = await import("./meetings.js");
    expect(updateMentorSchema.parse({ available: false })).toEqual({ available: false });
    expect(updateMeetingSchema.parse({ status: "cancelled" })).toEqual({ status: "cancelled" });
    expect(updateMeetingSchema.safeParse({}).success).toBe(false);
  });
});
