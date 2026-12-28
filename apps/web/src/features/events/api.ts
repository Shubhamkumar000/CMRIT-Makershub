import type { AdminEventsQuery, EventInput, EventStatus, EventView, UpdateEventInput } from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type AdminEventsPage = {
  events: EventView[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<EventStatus, number>>;
};

const send = (path: string, method: string, body: unknown) => apiRequest(path, { method, body: JSON.stringify(body) });

export const eventsAPI = {
  list: (): Promise<{ events: EventView[] }> => apiRequest("/events"),
  get: (slug: string): Promise<{ event: EventView }> => apiRequest(`/events/public/${slug}`),

  // Admin
  adminList: (query: Partial<AdminEventsQuery>): Promise<AdminEventsPage> =>
    apiRequest(
      `/events/admin?${toQueryString(Object.fromEntries(Object.entries(query).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  adminGet: (id: string): Promise<{ event: EventView }> => apiRequest(`/events/admin/${id}`),
  create: (input: EventInput, publish: boolean): Promise<{ event: EventView }> =>
    send(`/events${publish ? "?publish=true" : ""}`, "POST", input),
  update: (id: string, input: UpdateEventInput): Promise<{ event: EventView }> => send(`/events/${id}`, "PATCH", input),
  setStatus: (id: string, status: EventStatus): Promise<{ event: EventView }> =>
    send(`/events/${id}/status`, "POST", { status }),
  remove: (id: string): Promise<{ message: string }> => apiRequest(`/events/${id}`, { method: "DELETE" }),
};
