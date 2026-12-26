// In-app notifications (no email). Each is addressed to one account; admins each get their own copy.
export const NOTIFICATION_TYPES = [
  "ticket_created",
  "ticket_status_changed",
  "ticket_comment",
  "ticket_reopened",
  "booking_created",
  "booking_cancelled",
  "booking_moved",
  "recommendation",
  "msme_created",
  "support_status_updated",
  "application_submitted",
  "application_status",
  "startup_incubated",
  "startup_invite",
  "startup_member",
  "startup_message",
  "startup_update",
  "startup_feed",
  "startup_status",
  "connect_request",
  "meeting",
  "mentor_request",
  "mentorship",
  "msme_application",
  "msme_onboarded",
  "support_request",
  "business_message",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATIONS_PAGE_SIZE = 20;

export type NotificationView = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  // An in-app path to open, e.g. /tickets/<id>.
  link: string | null;
  read: boolean;
  createdAt: string;
};

export type NotificationPage = {
  notifications: NotificationView[];
  unreadCount: number;
  // Pass as `before` to load older notifications; null when there are no more.
  nextCursor: string | null;
};
