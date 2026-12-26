import type { AuthUser, ChangePasswordInput, RegisterInput, UpdateProfileInput } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

const post = (endpoint: string, body?: unknown) =>
  apiRequest(endpoint, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export type AuthSettings = { emailVerificationRequired: boolean; emailEnabled: boolean };

export const authAPI = {
  settings: (): Promise<AuthSettings> => apiRequest("/auth/settings"),
  me: (): Promise<{ user: AuthUser }> => apiRequest("/auth/me"),
  register: (
    data: RegisterInput,
  ): Promise<{ message: string; emailVerificationRequired: boolean; verificationEmailSent: boolean }> =>
    post("/auth/register", data),
  login: (email: string, password: string): Promise<{ user: AuthUser }> => post("/auth/login", { email, password }),
  adminLogin: (username: string, password: string): Promise<{ user: AuthUser }> =>
    post("/auth/admin-login", { username, password }),
  logout: () => post("/auth/logout"),
  logoutAll: () => post("/auth/logout-all"),
  verifyEmail: (token: string): Promise<{ message: string }> => post("/auth/verify-email", { token }),
  resendVerification: (email: string): Promise<{ message: string }> => post("/auth/resend-verification", { email }),
  forgotPassword: (email: string): Promise<{ message: string }> => post("/auth/forgot-password", { email }),
  resetPassword: (email: string, token: string, newPassword: string): Promise<{ message: string }> =>
    post("/auth/reset-password", { email, token, newPassword }),
};

export const profileAPI = {
  get: (): Promise<{ user: AuthUser }> => apiRequest("/users/me"),
  update: (data: UpdateProfileInput): Promise<{ user: AuthUser; message: string }> =>
    apiRequest("/users/me", { method: "PUT", body: JSON.stringify(data) }),
  changeEmail: (email: string): Promise<{ user: AuthUser; pending: boolean; message: string }> =>
    post("/users/me/email", { email }),
  requestPasswordCode: (): Promise<{ message: string }> => post("/users/me/password/code"),
  changePassword: (data: ChangePasswordInput): Promise<{ message: string }> =>
    apiRequest("/users/me/password", { method: "PUT", body: JSON.stringify(data) }),
};
