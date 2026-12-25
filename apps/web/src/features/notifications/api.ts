import type { NotificationPage, NotificationView } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

export const notificationsAPI = {
  list: (before?: string): Promise<NotificationPage> =>
    apiRequest(`/notifications${before ? `?before=${encodeURIComponent(before)}` : ""}`),
  unreadCount: (): Promise<{ unreadCount: number }> => apiRequest("/notifications/unread-count"),
  markRead: (id: string): Promise<{ notification: NotificationView }> =>
    apiRequest(`/notifications/${id}/read`, { method: "POST" }),
  markUnread: (id: string): Promise<{ notification: NotificationView }> =>
    apiRequest(`/notifications/${id}/unread`, { method: "POST" }),
  markAllRead: (): Promise<{ unreadCount: number }> => apiRequest("/notifications/read-all", { method: "POST" }),
  remove: (id: string): Promise<{ message: string }> => apiRequest(`/notifications/${id}`, { method: "DELETE" }),
};
