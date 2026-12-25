import { apiRequest } from "@/lib/http";

export const ticketsAPI = {
  create: (ticketData: any) =>
    apiRequest("/tickets", {
      method: "POST",
      body: JSON.stringify(ticketData),
    }),

  getMyTickets: () => apiRequest("/tickets/my-tickets"),

  getAll: () => apiRequest("/tickets"),

  updateStatus: (id: string, status: any) =>
    apiRequest(`/tickets/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(status),
    }),

  delete: (id: string) =>
    apiRequest(`/tickets/${id}`, {
      method: "DELETE",
    }),
};
