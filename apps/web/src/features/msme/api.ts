import type {
  AdminMsmeApplicationsQuery,
  AdminSupportRequestInput,
  AuthUser,
  BusinessMessageView,
  BusinessView,
  CreateMeetingInput,
  CreateSupportRequestInput,
  MeetingView,
  MsmeApplicationAction,
  MsmeApplicationInput,
  MsmeApplicationStatus,
  MsmeApplicationView,
  MsmeInviteView,
  SupportRequestView,
  UpdateBusinessInput,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

const send = (path: string, method: string, body?: unknown) =>
  apiRequest(path, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const b = (id: string, path = "") => `/msme/businesses/${id}${path}`;

export type AdminMsmeApplicationsPage = {
  applications: MsmeApplicationView[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<MsmeApplicationStatus, number>>;
};

export const msmeAPI = {
  // Public
  apply: (input: MsmeApplicationInput): Promise<{ reference: string }> => send("/msme/applications", "POST", input),
  invite: (token: string): Promise<{ invite: MsmeInviteView }> => apiRequest(`/msme/join/${token}`),
  join: (token: string, name: string, password: string): Promise<{ user: AuthUser; businessId: string }> =>
    send("/msme/join", "POST", { token, name, password }),
  claim: (token: string): Promise<{ businessId: string }> => send("/msme/join/claim", "POST", { token }),

  // Owner / admin
  mine: (): Promise<{ businesses: BusinessView[] }> => apiRequest("/msme/businesses/mine"),
  get: (id: string): Promise<{ business: BusinessView }> => apiRequest(b(id)),
  update: (id: string, input: Partial<UpdateBusinessInput>): Promise<{ business: BusinessView }> =>
    send(b(id), "PATCH", input),
  requests: (id: string): Promise<{ requests: SupportRequestView[] }> => apiRequest(b(id, "/requests")),
  createRequest: (id: string, input: Partial<CreateSupportRequestInput>): Promise<{ request: SupportRequestView }> =>
    send(b(id, "/requests"), "POST", input),
  updateRequest: (
    id: string,
    requestId: string,
    input: Partial<AdminSupportRequestInput>,
  ): Promise<{ request: SupportRequestView }> => send(b(id, `/requests/${requestId}`), "PATCH", input),
  commentOnRequest: (id: string, requestId: string, body: string): Promise<{ request: SupportRequestView }> =>
    send(b(id, `/requests/${requestId}/comments`), "POST", { body }),
  messages: (id: string): Promise<{ messages: BusinessMessageView[] }> => apiRequest(b(id, "/messages")),
  sendMessage: (id: string, body: string): Promise<{ message: BusinessMessageView }> =>
    send(b(id, "/messages"), "POST", { body }),
  meetings: (id: string): Promise<{ meetings: MeetingView[] }> => apiRequest(b(id, "/meetings")),
  createMeeting: (id: string, input: Partial<CreateMeetingInput>): Promise<{ meeting: MeetingView }> =>
    send(b(id, "/meetings"), "POST", input),

  // Admin
  applications: (query: Partial<AdminMsmeApplicationsQuery>): Promise<AdminMsmeApplicationsPage> =>
    apiRequest(
      `/msme/applications?${toQueryString(Object.fromEntries(Object.entries(query).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  application: (id: string): Promise<{ application: MsmeApplicationView }> => apiRequest(`/msme/applications/${id}`),
  act: (
    id: string,
    action: MsmeApplicationAction,
  ): Promise<{ application: MsmeApplicationView; inviteLink: string | null }> =>
    send(`/msme/applications/${id}/actions`, "POST", action),
  businesses: (params: { q?: string; status?: string }): Promise<{ businesses: BusinessView[] }> =>
    apiRequest(`/msme/businesses?${toQueryString(params)}`),
  allRequests: (status?: string): Promise<{ requests: SupportRequestView[] }> =>
    apiRequest(`/msme/support-requests?${toQueryString({ status })}`),
};
