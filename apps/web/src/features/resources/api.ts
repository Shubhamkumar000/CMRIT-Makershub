import { apiRequest, toQueryString } from "@/lib/http";

export const resourcesAPI = {
  getAll: (params: { search?: string; category?: string; type?: string; featured?: string } = {}) => {
    const query = toQueryString(params);
    return apiRequest(`/resources?${query}`);
  },

  getAdminAll: () => apiRequest("/resources/admin"),

  getDetails: (id: string) => apiRequest(`/resources/${id}`),

  create: (data: any) =>
    apiRequest("/resources", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: any) =>
    apiRequest(`/resources/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest(`/resources/${id}`, {
      method: "DELETE",
    }),

  toggleStatus: (id: string) =>
    apiRequest(`/resources/${id}/status`, {
      method: "PATCH",
    }),

  toggleFeatured: (id: string) =>
    apiRequest(`/resources/${id}/featured`, {
      method: "PATCH",
    }),

  trackView: (id: string) =>
    apiRequest(`/resources/${id}/view`, {
      method: "POST",
    }),

  trackDownload: (id: string) =>
    apiRequest(`/resources/${id}/download`, {
      method: "POST",
    }),
};
