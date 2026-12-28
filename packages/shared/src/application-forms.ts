import { z } from "zod";

// The two incubation application forms, described as data. The web app renders the form from these definitions and
// the API validates answers against the same definitions, so a rule (required, length, options) lives in one place.
// Answers are stored as answers[sectionKey][fieldKey]; the keys match the older free-form data, so existing
// applications still display.

export const APPLICATION_TRACKS = ["startup", "idea"] as const;
export type ApplicationTrack = (typeof APPLICATION_TRACKS)[number];

export type FormFieldType = "text" | "textarea" | "number" | "url" | "select" | "multiselect" | "document" | "images";

export type FormField = {
  key: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  // Text: maximum characters. Number: maximum value. Images: maximum count.
  max?: number;
  options?: readonly string[];
  // Shown only when another field in the same section has this value.
  showIf?: { field: string; equals: string };
  // Personal details (links, college) that are not needed to judge the idea; never sent to the AI summary.
  private?: boolean;
};

export type FormSection = { key: string; title: string; description?: string; fields: readonly FormField[] };
export type ApplicationForm = {
  track: ApplicationTrack;
  title: string;
  intro: string;
  sections: readonly FormSection[];
};

const YES_NO = ["Yes", "No"] as const;
export const PRODUCT_STAGES = ["Idea", "Prototype", "MVP", "Live"] as const;
export const STARTUP_SUPPORT_OPTIONS = [
  "Tech / product development",
  "UI / UX",
  "Marketing & growth",
  "Fundraising",
  "Legal / compliance",
  "Hiring",
  "Mentorship",
  "Lab & equipment access",
] as const;
export const IDEA_SUPPORT_OPTIONS = [
  "Idea validation",
  "Finding a team",
  "Tech help",
  "Business strategy",
  "Mentorship",
  "Lab & equipment access",
] as const;

export const MAX_APPLICATION_SCREENSHOTS = 5;

const startupForm: ApplicationForm = {
  track: "startup",
  title: "I have a startup",
  intro: "For teams already building something: a prototype, an MVP or a live product.",
  sections: [
    {
      key: "startupBasics",
      title: "Startup basics",
      fields: [
        { key: "name", label: "Startup name", type: "text", required: true, max: 80 },
        {
          key: "tagline",
          label: "Tagline",
          type: "text",
          required: true,
          max: 120,
          help: "One line, at most 15 words.",
        },
        {
          key: "elevatorPitch",
          label: "Elevator pitch",
          type: "textarea",
          required: true,
          max: 700,
          help: "What you do and for whom, in under 100 words.",
        },
        { key: "problemStatement", label: "The problem, in detail", type: "textarea", required: true, max: 2000 },
        {
          key: "targetAudience",
          label: "Who faces this problem?",
          type: "textarea",
          required: true,
          max: 1000,
          placeholder: "Be specific: who, where, how often",
        },
        {
          key: "pitchDeck",
          label: "Pitch deck",
          type: "document",
          help: "PDF or PowerPoint, up to 10 MB.",
        },
      ],
    },
    {
      key: "founderInformation",
      title: "About you",
      description: "Your name, email and phone come from your account.",
      fields: [
        {
          key: "collegeDeptYear",
          label: "College / department / year",
          type: "text",
          max: 120,
          placeholder: "e.g. CMRIT / CSE / 3rd year",
          private: true,
        },
        { key: "linkedin", label: "LinkedIn profile", type: "url", private: true },
        { key: "github", label: "GitHub or portfolio", type: "url", private: true },
        { key: "prevExperience", label: "Have you started a company before?", type: "select", options: YES_NO },
        {
          key: "prevExperienceDetails",
          label: "Tell us about it",
          type: "textarea",
          max: 1000,
          showIf: { field: "prevExperience", equals: "Yes" },
        },
        { key: "workExperience", label: "Internships or work experience", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "teamDetails",
      title: "Team",
      fields: [
        { key: "size", label: "Team size", type: "number", required: true, max: 100 },
        { key: "duration", label: "How long have you worked together?", type: "text", max: 80 },
        {
          key: "cofounders",
          label: "Co-founders and their roles",
          type: "textarea",
          max: 1000,
          placeholder: "Name (role), Name (role)",
          private: true,
        },
        { key: "equitySplit", label: "Equity split", type: "text", max: 80, placeholder: "e.g. 60/40" },
        { key: "conflicts", label: "Any conflicts in the team so far?", type: "select", options: YES_NO },
      ],
    },
    {
      key: "problemValidation",
      title: "Problem validation",
      fields: [
        { key: "validationDiscovery", label: "How did you discover this problem?", type: "textarea", max: 1000 },
        { key: "validationExperience", label: "Have you faced it yourself?", type: "select", options: YES_NO },
        { key: "validationInterviewsCount", label: "People you have interviewed", type: "number", max: 1_000_000 },
        { key: "validationInsights", label: "What did you learn from them?", type: "textarea", max: 2000 },
        { key: "validationSurveyLink", label: "Survey link", type: "url" },
        { key: "validationSurveyFile", label: "Survey results file", type: "document" },
      ],
    },
    {
      key: "solutionDetails",
      title: "Solution",
      fields: [
        { key: "solutionExplanation", label: "Your solution, explained", type: "textarea", required: true, max: 2000 },
        { key: "solutionBetter", label: "Why is it better than what exists?", type: "textarea", max: 1500 },
        { key: "solutionFeatures", label: "Key features", type: "textarea", max: 1500 },
        { key: "solutionReplicate", label: "What makes it hard to copy?", type: "textarea", max: 1500 },
      ],
    },
    {
      key: "productStage",
      title: "Product",
      fields: [
        { key: "currentStage", label: "Current stage", type: "select", required: true, options: PRODUCT_STAGES },
        { key: "demoLink", label: "Demo, website or repository", type: "url" },
        {
          key: "screenshots",
          label: "Screenshots",
          type: "images",
          max: MAX_APPLICATION_SCREENSHOTS,
          help: `Up to ${MAX_APPLICATION_SCREENSHOTS} images.`,
        },
      ],
    },
    {
      key: "tractionMetrics",
      title: "Traction",
      description: "Leave blank what doesn't apply yet.",
      fields: [
        { key: "usersCount", label: "Number of users", type: "number", max: 1_000_000_000 },
        { key: "activeUsers", label: "Active users (daily / monthly)", type: "text", max: 120 },
        { key: "growthRate", label: "Monthly growth rate (%)", type: "number", max: 100_000 },
        { key: "revenue", label: "Revenue so far", type: "text", max: 120 },
        { key: "retentionRate", label: "Retention rate", type: "text", max: 120 },
      ],
    },
    {
      key: "targetMarket",
      title: "Market",
      fields: [
        { key: "targetAudienceText", label: "Your first customers, very specifically", type: "textarea", max: 1000 },
        { key: "marketSize", label: "Market size (TAM / SAM / SOM)", type: "text", max: 200 },
        { key: "geographyFocus", label: "Geography", type: "text", max: 120, placeholder: "e.g. Bengaluru, India" },
      ],
    },
    {
      key: "competition",
      title: "Competition",
      fields: [
        { key: "competitors", label: "Competitors", type: "textarea", max: 1000 },
        { key: "competitorsPros", label: "What do they do well?", type: "textarea", max: 1000 },
        { key: "whyChooseUs", label: "Why will users choose you?", type: "textarea", max: 1000 },
        { key: "uniqueAdvantage", label: "Your unique advantage", type: "textarea", required: true, max: 1000 },
      ],
    },
    {
      key: "businessModel",
      title: "Business model",
      fields: [
        { key: "revenueModel", label: "How will you make money?", type: "textarea", max: 1000 },
        { key: "pricingStrategy", label: "Pricing", type: "textarea", max: 1000 },
        { key: "revenueStreams", label: "Revenue streams", type: "textarea", max: 1000 },
        { key: "unitEconomics", label: "Unit economics (CAC / LTV / margin)", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "techOperations",
      title: "Technology & operations",
      fields: [
        { key: "techStack", label: "Tech stack", type: "text", max: 200 },
        { key: "productBuilder", label: "Who built the product?", type: "text", max: 200 },
        { key: "dependencies", label: "Dependencies (APIs, suppliers, tools)", type: "textarea", max: 1000 },
        { key: "scalabilityConcerns", label: "Scalability concerns", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "growthStrategy",
      title: "Growth",
      fields: [
        { key: "userAcquisition", label: "How will you get users?", type: "textarea", max: 1000 },
        { key: "marketingChannels", label: "Marketing channels", type: "textarea", max: 1000 },
        { key: "experimentsTried", label: "Experiments tried so far", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "supportRequired",
      title: "Support you need",
      fields: [
        {
          key: "supportOptions",
          label: "What help do you need from the incubation centre?",
          type: "multiselect",
          required: true,
          options: STARTUP_SUPPORT_OPTIONS,
        },
        { key: "supportHelpExplain", label: "Explain specifically", type: "textarea", max: 1500 },
      ],
    },
    {
      key: "roadmapVision",
      title: "Roadmap",
      fields: [
        { key: "goals3Months", label: "Goals for the next 3 months", type: "textarea", max: 1000 },
        { key: "goals6Months", label: "Goals for the next 6 months", type: "textarea", max: 1000 },
        { key: "longTermVision", label: "Where you want to be in 1–3 years", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "fundingStatus",
      title: "Funding",
      fields: [
        {
          key: "fundingStatus",
          label: "Funding so far",
          type: "select",
          options: ["Bootstrapped", "Self-funded", "Pre-seed / angel", "Seed funded", "Grant funded"],
        },
        { key: "fundingDetails", label: "Amount and source", type: "text", max: 200 },
        { key: "raisingPlans", label: "Planning to raise?", type: "select", options: YES_NO },
      ],
    },
    {
      key: "founderMindset",
      title: "You as a founder",
      fields: [
        { key: "whyBuild", label: "Why are you building this?", type: "textarea", required: true, max: 1500 },
        { key: "biggestChallenge", label: "Biggest challenge so far", type: "textarea", max: 1000 },
        { key: "actionOnFailure", label: "What will you do if this fails?", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "finalFilter",
      title: "Last question",
      fields: [
        {
          key: "whySelect",
          label: "Why should the incubation centre select you?",
          type: "textarea",
          required: true,
          max: 2000,
        },
      ],
    },
  ],
};

const ideaForm: ApplicationForm = {
  track: "idea",
  title: "I have an idea",
  intro: "For early ideas that are not built yet. We help you validate it, find a team and build it.",
  sections: [
    {
      key: "ideaBasics",
      title: "Your idea",
      fields: [
        { key: "title", label: "Idea title", type: "text", required: true, max: 80 },
        {
          key: "elevatorPitch",
          label: "The idea in one or two lines",
          type: "textarea",
          required: true,
          max: 500,
        },
        { key: "problemStatement", label: "The problem it solves", type: "textarea", required: true, max: 2000 },
        { key: "targetAudience", label: "Who faces this problem?", type: "textarea", required: true, max: 1000 },
        { key: "pitchDeck", label: "Pitch deck or concept note", type: "document", help: "PDF or PowerPoint." },
      ],
    },
    {
      key: "personalInfo",
      title: "About you",
      description: "Your name, email and phone come from your account.",
      fields: [
        {
          key: "collegeDeptYear",
          label: "College / department / year",
          type: "text",
          max: 120,
          placeholder: "e.g. CMRIT / EEE / 4th year",
          private: true,
        },
        { key: "linkedin", label: "LinkedIn profile", type: "url", private: true },
        { key: "github", label: "GitHub or portfolio", type: "url", private: true },
      ],
    },
    {
      key: "problemUnderstanding",
      title: "The problem",
      fields: [
        { key: "whyExists", label: "Why does this problem exist?", type: "textarea", max: 1500 },
        { key: "currentSolutions", label: "How do people solve it today?", type: "textarea", max: 1500 },
        { key: "currentSolutionsCons", label: "What's wrong with those solutions?", type: "textarea", max: 1500 },
      ],
    },
    {
      key: "solutionDetails",
      title: "Your solution",
      fields: [
        { key: "ideaDetails", label: "Your idea in detail", type: "textarea", required: true, max: 2000 },
        { key: "keyFeatures", label: "Key features", type: "textarea", max: 1500 },
        { key: "whyWillWork", label: "Why do you think it will work?", type: "textarea", max: 1500 },
      ],
    },
    {
      key: "validationLight",
      title: "Validation",
      fields: [
        { key: "talkedToUsers", label: "Have you talked to potential users?", type: "select", options: YES_NO },
        {
          key: "talkedToUsersInsights",
          label: "What did you learn?",
          type: "textarea",
          max: 1500,
          showIf: { field: "talkedToUsers", equals: "Yes" },
        },
        { key: "researchDone", label: "Research done so far", type: "textarea", max: 1500 },
      ],
    },
    {
      key: "teamCollaboration",
      title: "Team",
      fields: [
        { key: "teamType", label: "Solo or team?", type: "select", required: true, options: ["Solo", "Team"] },
        { key: "lookingForCofounders", label: "Looking for co-founders?", type: "select", options: YES_NO },
        { key: "preferredRoles", label: "Roles you want in teammates", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "interestCommitment",
      title: "Commitment",
      fields: [
        { key: "whyBuild", label: "Why do you want to build this?", type: "textarea", max: 1500 },
        { key: "hoursPerWeek", label: "Hours per week you can commit", type: "number", required: true, max: 100 },
        { key: "readyLongTerm", label: "Ready for a long startup journey?", type: "select", options: YES_NO },
      ],
    },
    {
      key: "flexibility",
      title: "Flexibility",
      fields: [
        { key: "openToChange", label: "Open to changing the idea?", type: "select", options: YES_NO },
        { key: "openToJoinOther", label: "Open to joining someone else's startup?", type: "select", options: YES_NO },
      ],
    },
    {
      key: "supportNeeded",
      title: "Support you need",
      fields: [
        {
          key: "supportOptions",
          label: "What help do you need from the incubation centre?",
          type: "multiselect",
          required: true,
          options: IDEA_SUPPORT_OPTIONS,
        },
      ],
    },
    {
      key: "goals",
      title: "Goals",
      fields: [
        {
          key: "primaryGoal",
          label: "What do you want from incubation?",
          type: "select",
          options: ["Build an MVP", "Learn business fundamentals", "Network and mentorship", "Join a co-founder team"],
        },
      ],
    },
    {
      key: "thinkingAbility",
      title: "How you think",
      fields: [
        { key: "actionOnFailure", label: "If this idea fails, what will you do next?", type: "textarea", max: 1000 },
        { key: "careProblem", label: "One problem you care deeply about", type: "textarea", max: 1000 },
      ],
    },
    {
      key: "finalFilter",
      title: "Last question",
      fields: [{ key: "whySelect", label: "Why should we select you?", type: "textarea", required: true, max: 2000 }],
    },
  ],
};

export const APPLICATION_FORMS: Record<ApplicationTrack, ApplicationForm> = { startup: startupForm, idea: ideaForm };

export type ApplicationAnswers = Record<string, Record<string, unknown>>;

const DEFAULT_MAX: Partial<Record<FormFieldType, number>> = { text: 200, textarea: 2000 };

const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

// Whether a field applies, given the other answers in its section (fields with showIf can be hidden).
export const isFieldShown = (field: FormField, section: Record<string, unknown> | undefined) =>
  !field.showIf || section?.[field.showIf.field] === field.showIf.equals;

// The value schema for one field, ignoring whether it is required (checked separately so the message names it).
const valueSchema = (field: FormField): z.ZodType<unknown> => {
  const tooLong = `${field.label} must be at most ${field.max ?? DEFAULT_MAX[field.type]} characters`;
  switch (field.type) {
    case "text":
    case "textarea":
      return z
        .string({ error: `${field.label} must be text` })
        .trim()
        .max(field.max ?? DEFAULT_MAX[field.type] ?? 2000, tooLong);
    case "number":
      return z
        .union([z.number(), z.string().trim()], { error: `${field.label} must be a number` })
        .transform((value) => (value === "" ? null : Number(value)))
        .refine((value) => value === null || (Number.isFinite(value) && value >= 0), {
          message: `${field.label} must be zero or more`,
        })
        .refine((value) => value === null || field.max === undefined || value <= field.max, {
          message: `${field.label} must be at most ${field.max}`,
        });
    case "url":
    case "document":
      return z
        .string({ error: `${field.label} must be a link` })
        .trim()
        .max(500, `${field.label} is too long`)
        .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), {
          message: `${field.label} must be a link starting with http:// or https://`,
        });
    case "select":
      return z
        .string({ error: `Choose an option for ${field.label}` })
        .refine((value) => value === "" || (field.options ?? []).includes(value), {
          message: `Choose an option for ${field.label}`,
        });
    case "multiselect":
      return z
        .array(z.string(), { error: `Choose options for ${field.label}` })
        .refine((values) => values.every((value) => (field.options ?? []).includes(value)), {
          message: `Choose options for ${field.label}`,
        })
        .transform((values) => [...new Set(values)]);
    case "images":
      return z
        .array(
          z
            .string()
            .trim()
            .regex(/^https:\/\/\S+$/i, "Invalid image"),
          { error: "Invalid images" },
        )
        .max(field.max ?? 5, `Add at most ${field.max ?? 5} images for ${field.label}`);
  }
};

// Validates and normalises a full set of answers for a track. Unknown sections and fields are dropped; hidden fields
// are cleared; required fields must be filled. Error paths look like "answers.startupBasics.name".
export const answersSchema = (track: ApplicationTrack) =>
  z.record(z.string(), z.record(z.string(), z.unknown()), { error: "Answers are required" }).transform((raw, ctx) => {
    const result: ApplicationAnswers = {};
    for (const section of APPLICATION_FORMS[track].sections) {
      const input = raw[section.key] ?? {};
      const output: Record<string, unknown> = {};
      for (const field of section.fields) {
        const path = [section.key, field.key];
        const value = input[field.key];
        if (!isFieldShown(field, input) || isBlank(value)) {
          if (field.required && isFieldShown(field, input)) {
            ctx.addIssue({
              code: "custom",
              path,
              message:
                field.type === "multiselect" || field.type === "select"
                  ? `Choose an option for "${field.label}"`
                  : `"${field.label}" is required`,
            });
          }
          continue;
        }
        const parsed = valueSchema(field).safeParse(value);
        if (!parsed.success) {
          ctx.addIssue({ code: "custom", path, message: parsed.error.issues[0]?.message ?? "Invalid value" });
          continue;
        }
        if (!isBlank(parsed.data)) output[field.key] = parsed.data;
        else if (field.required) ctx.addIssue({ code: "custom", path, message: `"${field.label}" is required` });
      }
      if (Object.keys(output).length > 0) result[section.key] = output;
    }
    return result;
  });

// Every uploaded file URL in a set of answers (documents and images), for checking they are our own uploads.
export const answerFileUrls = (track: ApplicationTrack, answers: ApplicationAnswers): string[] =>
  APPLICATION_FORMS[track].sections.flatMap((section) =>
    section.fields.flatMap((field) => {
      const value = answers[section.key]?.[field.key];
      if (field.type === "document" && typeof value === "string" && value) return [value];
      if (field.type === "images" && Array.isArray(value))
        return value.filter((v): v is string => typeof v === "string");
      return [];
    }),
  );

// The venture's name and pitch from a set of answers (either track).
export const ventureNameOf = (track: ApplicationTrack, answers: ApplicationAnswers) => {
  const value = track === "startup" ? answers.startupBasics?.name : answers.ideaBasics?.title;
  return typeof value === "string" ? value : "";
};
export const venturePitchOf = (track: ApplicationTrack, answers: ApplicationAnswers) => {
  const value = track === "startup" ? answers.startupBasics?.elevatorPitch : answers.ideaBasics?.elevatorPitch;
  return typeof value === "string" ? value : "";
};

// A readable label for an answer key such as "startupBasics.name", for the AI summary's source links.
export const fieldLabelOf = (track: ApplicationTrack, sourceKey: string) => {
  const [sectionKey, fieldKey] = sourceKey.split(".");
  const section = APPLICATION_FORMS[track].sections.find((s) => s.key === sectionKey);
  const field = section?.fields.find((f) => f.key === fieldKey);
  return field ? `${section!.title} › ${field.label}` : null;
};
