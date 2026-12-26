import type {
  AdminStartupsQuery,
  BudgetEntryInput,
  BudgetEntryView,
  BudgetSummary,
  ConnectRequestInput,
  ConnectRequestView,
  ConnectStatus,
  FeedModerationInput,
  FeedPage,
  FounderKind,
  InviteMemberInput,
  InviteView,
  MemberView,
  MilestoneInput,
  MilestoneView,
  MyInviteView,
  ProgressUpdateInput,
  ProgressUpdateView,
  PublicStartupView,
  StartupMessageView,
  StartupProfileInput,
  StartupStatus,
  StartupSummaryView,
  StartupView,
  StartupViewerRole,
  UpdateType,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type MyStartup = StartupSummaryView & { viewerRole: StartupViewerRole };
export type AdminStartupsFilters = Partial<Omit<AdminStartupsQuery, "page">> & { page?: number };
export type AdminStartupsPage = {
  startups: StartupSummaryView[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<StartupStatus, number>>;
  feedPending: number;
  discontinueRequests: number;
};

const send = (path: string, method: string, body: unknown = {}) =>
  apiRequest(path, { method, body: JSON.stringify(body) });
const s = (ref: string, path = "") => `/startups/${encodeURIComponent(ref)}${path}`;

export const startupsAPI = {
  // Public
  feed: (params: { cursor?: string; kind?: FounderKind }): Promise<FeedPage> =>
    apiRequest(`/startups/feed?${toQueryString(params)}`),
  publicStartup: (slug: string): Promise<{ startup: PublicStartupView }> => apiRequest(`/startups/public/${slug}`),
  connect: (slug: string, input: ConnectRequestInput) => send(`/startups/public/${slug}/connect`, "POST", input),

  // The signed-in account
  mine: (): Promise<{ startups: MyStartup[] }> => apiRequest("/startups/mine"),
  invites: (): Promise<{ invites: MyInviteView[] }> => apiRequest("/startups/invites"),
  respondToInvite: (
    id: string,
    accept: boolean,
  ): Promise<{ startup: { id: string; slug: string; name: string } | null }> =>
    send(`/startups/invites/${id}/respond`, "POST", { accept }),

  // Dashboard
  get: (ref: string): Promise<{ startup: StartupView }> => apiRequest(s(ref)),
  saveProfile: (ref: string, profile: StartupProfileInput): Promise<{ startup: StartupView }> =>
    send(s(ref, "/profile"), "PUT", profile),
  submitFeed: (ref: string): Promise<{ startup: StartupView }> => send(s(ref, "/feed/submit"), "POST"),
  setFeedVisibility: (ref: string, visible: boolean): Promise<{ startup: StartupView }> =>
    send(s(ref, "/feed/visibility"), "POST", { visible }),

  team: (ref: string): Promise<{ members: MemberView[]; invites: InviteView[] }> => apiRequest(s(ref, "/team")),
  invite: (ref: string, input: InviteMemberInput): Promise<{ invite: InviteView }> =>
    send(s(ref, "/team/invites"), "POST", input),
  revokeInvite: (ref: string, id: string) => send(s(ref, `/team/invites/${id}`), "DELETE"),
  updateMember: (ref: string, userId: string, input: { role?: string; title?: string }) =>
    send(s(ref, `/team/members/${userId}`), "PATCH", input),
  removeMember: (ref: string, userId: string) => send(s(ref, `/team/members/${userId}`), "DELETE"),

  updates: (ref: string, type?: UpdateType): Promise<{ updates: ProgressUpdateView[] }> =>
    apiRequest(s(ref, `/updates${type ? `?type=${type}` : ""}`)),
  postUpdate: (ref: string, input: ProgressUpdateInput): Promise<{ update: ProgressUpdateView }> =>
    send(s(ref, "/updates"), "POST", input),
  editUpdate: (ref: string, id: string, input: ProgressUpdateInput): Promise<{ update: ProgressUpdateView }> =>
    send(s(ref, `/updates/${id}`), "PUT", input),
  commentOnUpdate: (ref: string, id: string, body: string): Promise<{ update: ProgressUpdateView }> =>
    send(s(ref, `/updates/${id}/comments`), "POST", { body }),

  milestones: (ref: string): Promise<{ milestones: MilestoneView[] }> => apiRequest(s(ref, "/milestones")),
  saveMilestone: (ref: string, input: MilestoneInput, id?: string): Promise<{ milestone: MilestoneView }> =>
    send(s(ref, id ? `/milestones/${id}` : "/milestones"), id ? "PUT" : "POST", input),
  deleteMilestone: (ref: string, id: string) => send(s(ref, `/milestones/${id}`), "DELETE"),

  budget: (ref: string): Promise<{ entries: BudgetEntryView[]; summary: BudgetSummary }> =>
    apiRequest(s(ref, "/budget")),
  saveBudgetEntry: (ref: string, input: BudgetEntryInput, id?: string): Promise<{ entry: BudgetEntryView }> =>
    send(s(ref, id ? `/budget/${id}` : "/budget"), id ? "PUT" : "POST", input),
  deleteBudgetEntry: (ref: string, id: string) => send(s(ref, `/budget/${id}`), "DELETE"),

  messages: (ref: string): Promise<{ messages: StartupMessageView[]; hasMore: boolean }> =>
    apiRequest(s(ref, "/messages")),
  sendMessage: (ref: string, body: string): Promise<{ message: StartupMessageView }> =>
    send(s(ref, "/messages"), "POST", { body }),

  connectRequests: (ref: string): Promise<{ requests: ConnectRequestView[] }> => apiRequest(s(ref, "/connect")),
  setConnectStatus: (ref: string, id: string, status: ConnectStatus): Promise<{ request: ConnectRequestView }> =>
    send(s(ref, `/connect/${id}`), "PATCH", { status }),

  requestDiscontinue: (ref: string, reason: string): Promise<{ startup: StartupView }> =>
    send(s(ref, "/discontinue-request"), "POST", { reason }),
  cancelDiscontinue: (ref: string): Promise<{ startup: StartupView }> => send(s(ref, "/discontinue-request"), "DELETE"),

  // Admin
  list: (filters: AdminStartupsFilters): Promise<AdminStartupsPage> =>
    apiRequest(
      `/startups?${toQueryString(Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  moderateFeed: (ref: string, input: FeedModerationInput): Promise<{ startup: StartupView }> =>
    send(s(ref, "/feed/moderate"), "POST", input),
  setStatus: (ref: string, status: StartupStatus, reason: string): Promise<{ startup: StartupView }> =>
    send(s(ref, "/status"), "POST", { status, reason }),
  decideDiscontinue: (ref: string, approve: boolean, note: string): Promise<{ startup: StartupView }> =>
    send(s(ref, "/discontinue-request/decision"), "POST", { approve, note }),
  saveAdminNotes: (ref: string, adminNotes: string): Promise<{ startup: StartupView }> =>
    send(s(ref, "/admin-notes"), "PUT", { adminNotes }),
  saveMentorNeeds: (ref: string, mentorNeeds: string): Promise<{ startup: StartupView }> =>
    send(s(ref, "/mentor-needs"), "PUT", { mentorNeeds }),
};
