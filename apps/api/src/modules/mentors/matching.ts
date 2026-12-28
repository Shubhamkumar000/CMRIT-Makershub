import type { MentorMatch, MentorView } from "@makershub/shared";

// Mentor suggestions without AI: what the founders say they want from a mentor (and what the startup does) against
// each mentor's expertise, bio and past work. Words are reduced to concepts first, so "fundraising", "investors" and
// "VC" are the same need, and "IoT" matches "embedded sensors". When an AI key is configured, the AI's picks replace
// these once ready (mentor.service.ts); this is also the fallback whenever the AI is unavailable.

// Concept groups: any of the phrases (whole words, after light stemming) means the concept.
const CONCEPTS: Record<string, string[]> = {
  "IoT and embedded systems": [
    "iot",
    "internet of things",
    "embedded",
    "sensor",
    "microcontroller",
    "arduino",
    "raspberry pi",
    "firmware",
    "pcb",
    "electronics",
    "hardware",
  ],
  "AI and machine learning": [
    "ai",
    "ml",
    "machine learning",
    "artificial intelligence",
    "deep learning",
    "neural network",
    "computer vision",
    "nlp",
    "data science",
    "llm",
  ],
  "software and apps": [
    "software",
    "web",
    "app",
    "mobile",
    "android",
    "ios",
    "backend",
    "frontend",
    "full stack",
    "cloud",
    "saas",
    "api",
  ],
  "fundraising and finance": [
    "funding",
    "fundraise",
    "investor",
    "investment",
    "vc",
    "venture capital",
    "angel",
    "seed",
    "grant",
    "finance",
    "financial",
    "valuation",
    "pitch deck",
  ],
  "marketing and sales": [
    "marketing",
    "branding",
    "brand",
    "sales",
    "go to market",
    "gtm",
    "growth",
    "customer acquisition",
    "social media",
    "advertising",
  ],
  "business strategy": [
    "business model",
    "strategy",
    "operations",
    "scaling",
    "scale",
    "business plan",
    "revenue model",
    "pricing",
    "management",
  ],
  "legal and IP": [
    "legal",
    "ip",
    "intellectual property",
    "patent",
    "trademark",
    "compliance",
    "regulatory",
    "contract",
    "company registration",
  ],
  "product and design": ["product", "design", "ui", "ux", "user experience", "user research", "prototype", "mvp"],
  "manufacturing and fabrication": [
    "manufacturing",
    "fabrication",
    "cad",
    "3d printing",
    "cnc",
    "mechanical",
    "production",
    "supply chain",
  ],
  agriculture: ["agri", "agriculture", "agritech", "farming", "farmer", "crop", "soil", "irrigation"],
  "health and biotech": ["health", "healthcare", "medical", "medtech", "biotech", "hospital", "diagnostic", "pharma"],
  "energy and climate": [
    "energy",
    "solar",
    "renewable",
    "cleantech",
    "battery",
    "ev",
    "electric vehicle",
    "climate",
    "sustainability",
    "waste",
  ],
  education: ["education", "edtech", "learning platform", "teaching", "school"],
  "robotics and automation": ["robot", "robotics", "automation", "drone", "control system"],
  "research and testing": ["research", "testing", "validation", "experiment", "lab"],
};

const stem = (word: string) =>
  word.length <= 4
    ? word
    : word
        .replace(/ies$/, "y")
        .replace(/(ings|ing|ed|es|s)$/, "")
        .replace(/(ation|ment)$/, "");

const normalise = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(stem)
    .join(" ")} `;

const PHRASES: Array<[string, string]> = Object.entries(CONCEPTS).flatMap(([concept, phrases]) =>
  phrases.map((p): [string, string] => [` ${normalise(p).trim()} `, concept]),
);

// The concepts a text talks about.
export function conceptsOf(text: string): Set<string> {
  const norm = normalise(text);
  return new Set(PHRASES.filter(([phrase]) => norm.includes(phrase)).map(([, concept]) => concept));
}

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

// Ranks the mentors with space. Asked-for help counts most, then what the startup does; expertise counts more than
// bio or past work. Only mentors with something in common are suggested (the rest are under "See all mentors").
export function basicMatches(
  input: { needs: string; context: string },
  mentors: MentorView[],
  limit = 5,
): MentorMatch[] {
  const wanted = conceptsOf(input.needs);
  const about = conceptsOf(input.context);
  return mentors
    .filter((m) => m.hasSpace)
    .map((mentor) => {
      const expertise = conceptsOf(mentor.expertise.join(". "));
      const background = conceptsOf(`${mentor.bio} ${mentor.pastWork}`);
      const forNeeds = [...wanted].filter((c) => expertise.has(c));
      const forStartup = [...about].filter((c) => expertise.has(c) && !wanted.has(c));
      const backgroundNeeds = [...wanted].filter((c) => background.has(c) && !expertise.has(c));
      const backgroundStartup = [...about].filter((c) => background.has(c) && !expertise.has(c) && !wanted.has(c));
      const score = Math.min(
        100,
        forNeeds.length * 40 + forStartup.length * 20 + backgroundNeeds.length * 10 + backgroundStartup.length * 5,
      );
      const reason =
        forNeeds.length > 0
          ? `Expert in ${list(forNeeds)}, which you asked for.`
          : forStartup.length > 0
            ? `Expert in ${list(forStartup)}, which fits what you're building.`
            : backgroundNeeds.length > 0
              ? `Has worked on ${list(backgroundNeeds)}, which you asked for.`
              : `Has worked on ${list(backgroundStartup)}.`;
      return { mentorId: mentor.id, score, reason };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.mentorId.localeCompare(b.mentorId))
    .slice(0, limit);
}
