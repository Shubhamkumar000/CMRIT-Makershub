import type { MentorInput, MentorMatchesView, MentorshipView, MentorView } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

export type MentorRequestDetails = {
  name: string;
  tagline: string;
  about: string;
  problem: string;
  solution: string;
  stage: string;
  sector: string;
  founderName: string;
};
export type MyMentoring = {
  mentor: MentorView | null;
  mentorships: (MentorshipView & { details: MentorRequestDetails | null })[];
};

const send = (path: string, method: string, body: unknown = {}) =>
  apiRequest(path, { method, body: JSON.stringify(body) });

export const mentorsAPI = {
  // The signed-in mentor
  me: (): Promise<MyMentoring> => apiRequest("/mentors/me"),
  respond: (id: string, accept: boolean, note = ""): Promise<{ mentorship: MentorshipView }> =>
    send(`/mentors/me/mentorships/${id}/respond`, "POST", { accept, note }),
  endAsMentor: (id: string, reason: string) => send(`/mentors/me/mentorships/${id}/end`, "POST", { reason }),

  // Admin
  list: (includeArchived = false): Promise<{ mentors: MentorView[] }> =>
    apiRequest(`/mentors${includeArchived ? "?archived=true" : ""}`),
  create: (input: Partial<MentorInput>): Promise<{ mentor: MentorView }> => send("/mentors", "POST", input),
  update: (id: string, input: Partial<MentorInput> & { archived?: boolean }): Promise<{ mentor: MentorView }> =>
    send(`/mentors/${id}`, "PATCH", input),

  // A startup's team
  forStartup: (ref: string): Promise<{ mentors: MentorView[] }> => apiRequest(`/startups/${ref}/mentors`),
  matches: (ref: string): Promise<MentorMatchesView> => apiRequest(`/startups/${ref}/mentors/matches`),
  mentorships: (ref: string): Promise<{ mentorships: MentorshipView[] }> => apiRequest(`/startups/${ref}/mentorships`),
  request: (ref: string, mentorId: string, note: string): Promise<{ mentorship: MentorshipView }> =>
    send(`/startups/${ref}/mentorships`, "POST", { mentorId, note }),
  withdraw: (ref: string, id: string) => send(`/startups/${ref}/mentorships/${id}`, "DELETE"),
  end: (ref: string, id: string, reason: string) => send(`/startups/${ref}/mentorships/${id}/end`, "POST", { reason }),
};
