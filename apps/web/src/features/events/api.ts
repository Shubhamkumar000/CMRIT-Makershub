import { apiRequest } from "@/lib/http";

export const eventsAPI = {
  getAll: () => apiRequest("/events"),

  create: (eventData: any) =>
    apiRequest("/events", {
      method: "POST",
      body: JSON.stringify(eventData),
    }),

  update: (id: string, eventData: any) =>
    apiRequest(`/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(eventData),
    }),

  delete: (id: string) =>
    apiRequest(`/events/${id}`, {
      method: "DELETE",
    }),
};
