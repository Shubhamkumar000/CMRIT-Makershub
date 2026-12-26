import type { CreateMeetingInput, MeetingCandidate, MeetingView, UpdateMeetingInput } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

export const meetingsAPI = {
  mine: (): Promise<{ meetings: MeetingView[] }> => apiRequest("/meetings/mine"),
  get: (id: string): Promise<{ meeting: MeetingView }> => apiRequest(`/meetings/${id}`),
  update: (id: string, input: Partial<UpdateMeetingInput>): Promise<{ meeting: MeetingView }> =>
    apiRequest(`/meetings/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  addNote: (id: string, body: string): Promise<{ meeting: MeetingView }> =>
    apiRequest(`/meetings/${id}/notes`, { method: "POST", body: JSON.stringify({ body }) }),
  forStartup: (ref: string): Promise<{ meetings: MeetingView[] }> => apiRequest(`/startups/${ref}/meetings`),
  candidates: (ref: string): Promise<{ candidates: MeetingCandidate[] }> =>
    apiRequest(`/startups/${ref}/meetings/candidates`),
  createForStartup: (ref: string, input: Partial<CreateMeetingInput>): Promise<{ meeting: MeetingView }> =>
    apiRequest(`/startups/${ref}/meetings`, { method: "POST", body: JSON.stringify(input) }),
};
