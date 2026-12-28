import type { AdminUsersQuery, AuthUser, SetUserStatusInput } from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type AdminUser = AuthUser & { statusReason?: string; statusChangedAt?: string };
export type UserActivity = {
  bookings: number;
  tickets: number;
  applications: number;
  msme: { businessName: string; status: string; referenceId: string } | null;
};

export const adminUsersAPI = {
  list: (query: AdminUsersQuery): Promise<{ users: AdminUser[]; total: number; nextCursor: string | null }> =>
    apiRequest(`/admin/users?${toQueryString(query)}`),
  get: (id: string): Promise<{ user: AdminUser; activity: UserActivity }> => apiRequest(`/admin/users/${id}`),
  setStatus: (id: string, input: SetUserStatusInput): Promise<{ user: AdminUser; message: string }> =>
    apiRequest(`/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify(input) }),
};
