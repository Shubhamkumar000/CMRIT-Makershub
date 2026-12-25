export const USER_ROLES = ["student", "admin", "msme"] as const;
export type UserRole = (typeof USER_ROLES)[number];
