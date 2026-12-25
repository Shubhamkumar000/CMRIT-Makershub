import { apiRequest } from "@/lib/http";

export const authAPI = {
  register: (userData: any) =>
    apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(userData),
    }),

  login: (credentials: any) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }),

  adminLogin: (credentials: any) =>
    apiRequest("/auth/admin-login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }),

  getProfile: () => apiRequest("/auth/profile"),
};
