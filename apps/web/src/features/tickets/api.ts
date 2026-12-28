import type {
  AdminTicketsQuery,
  AdminUpdateTicketInput,
  CreateTicketInput,
  TicketImpact,
  TicketStatus,
  TicketSummary,
  TicketView,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type AdminTicketsFilters = Partial<Omit<AdminTicketsQuery, "page">> & { page?: number };
export type AdminTicketsPage = {
  tickets: TicketSummary[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<TicketStatus, number>>;
};

export const ticketsAPI = {
  create: (input: Partial<CreateTicketInput>): Promise<{ ticket: TicketView }> =>
    apiRequest("/tickets", { method: "POST", body: JSON.stringify(input) }),
  mine: (): Promise<{ tickets: TicketSummary[] }> => apiRequest("/tickets/mine"),
  get: (id: string): Promise<{ ticket: TicketView }> => apiRequest(`/tickets/${id}`),
  comment: (id: string, body: string): Promise<{ ticket: TicketView }> =>
    apiRequest(`/tickets/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  reopen: (id: string, reason: string): Promise<{ ticket: TicketView }> =>
    apiRequest(`/tickets/${id}/reopen`, { method: "POST", body: JSON.stringify({ reason }) }),
  listAll: (filters: AdminTicketsFilters): Promise<AdminTicketsPage> =>
    apiRequest(
      `/tickets?${toQueryString(Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  update: (id: string, input: AdminUpdateTicketInput): Promise<{ ticket: TicketView }> =>
    apiRequest(`/tickets/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  impact: (id: string): Promise<{ impact: TicketImpact }> => apiRequest(`/tickets/${id}/impact`),
  remove: (id: string): Promise<{ message: string }> => apiRequest(`/tickets/${id}`, { method: "DELETE" }),
};
