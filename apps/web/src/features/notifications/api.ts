import { apiRequest } from "@/lib/http";

export const notificationsAPI = {
  getAll: () => apiRequest("/notifications"),

  markRead: () =>
    apiRequest("/notifications/mark-read", {
      method: "PATCH",
    }),

  getUnreadCount: () => apiRequest("/notifications/unread-count"),

  delete: (id: string) =>
    apiRequest(`/notifications/${id}`, {
      method: "DELETE",
    }),
};
