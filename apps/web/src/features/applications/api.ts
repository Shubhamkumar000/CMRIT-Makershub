import type {
  AdminApplicationsQuery,
  AdminSetApplicationStatusInput,
  ApplicationAnswers,
  ApplicationStatus,
  ApplicationSummaryRow,
  ApplicationSummaryView,
  ApplicationTrack,
  ApplicationView,
  CreateMeetingInput,
  IncubateApplicationInput,
  MeetingView,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type ApplicationDetail = { application: ApplicationView; meetings: MeetingView[] };
export type AdminApplicationsFilters = Partial<Omit<AdminApplicationsQuery, "page">> & { page?: number };
export type AdminApplicationsPage = {
  applications: ApplicationSummaryRow[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<ApplicationStatus, number>>;
};

const post = (path: string, body: unknown = {}) => apiRequest(path, { method: "POST", body: JSON.stringify(body) });

export const applicationsAPI = {
  submit: (track: ApplicationTrack, answers: ApplicationAnswers): Promise<{ application: ApplicationView }> =>
    post("/applications", { track, answers, consent: true }),
  mine: (): Promise<{ applications: ApplicationView[] }> => apiRequest("/applications/mine"),
  get: (id: string): Promise<ApplicationDetail> => apiRequest(`/applications/${id}`),
  update: (id: string, answers: ApplicationAnswers): Promise<{ application: ApplicationView }> =>
    apiRequest(`/applications/${id}`, { method: "PUT", body: JSON.stringify({ answers }) }),
  withdraw: (id: string, reason: string): Promise<{ application: ApplicationView }> =>
    post(`/applications/${id}/withdraw`, { reason }),

  // Admin
  list: (filters: AdminApplicationsFilters): Promise<AdminApplicationsPage> =>
    apiRequest(
      `/applications?${toQueryString(Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  open: (id: string): Promise<ApplicationDetail> => post(`/applications/${id}/open`),
  setStatus: (id: string, input: Partial<AdminSetApplicationStatusInput>): Promise<ApplicationDetail> =>
    post(`/applications/${id}/status`, input),
  addNote: (id: string, body: string): Promise<ApplicationDetail> => post(`/applications/${id}/notes`, { body }),
  scheduleMeeting: (id: string, input: Partial<CreateMeetingInput>): Promise<ApplicationDetail> =>
    post(`/applications/${id}/meetings`, input),
  incubate: (
    id: string,
    input: Partial<IncubateApplicationInput>,
  ): Promise<ApplicationDetail & { startup: { id: string; slug: string } }> =>
    post(`/applications/${id}/incubate`, input),
  regenerateSummary: (id: string): Promise<{ summary: ApplicationSummaryView }> => post(`/applications/${id}/summary`),
};
