// Notification types the database currently accepts.
// KNOWN ISSUE (Phase 3.1): the API also tries to create "ticket_in_progress", "msme_created" and
// "support_status_updated" notifications, which this list rejects.
export const NOTIFICATION_TYPES = ["ticket_created", "ticket_updated", "ticket_resolved", "system"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
