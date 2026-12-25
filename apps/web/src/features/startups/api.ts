import { apiRequest, toQueryString } from "@/lib/http";

export const startupsAPI = {
  submitApplication: (data: { applicantType: string; ventureStage: string; formData: any }) => {
    return apiRequest("/startups", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getMyApplication: () => apiRequest("/startups/my-application"),

  getPublicStudent: () => apiRequest("/startups/public/student"),

  getPublicFaculty: () => apiRequest("/startups/public/faculty"),

  getPublicDetails: (id: string) => apiRequest(`/startups/public/${id}`),

  getAdminAll: (params: { search?: string; applicantType?: string; ventureStage?: string; status?: string } = {}) => {
    const query = toQueryString(params);
    return apiRequest(`/startups/admin?${query}`);
  },

  getAdminDetails: (id: string) => apiRequest(`/startups/admin/${id}`),

  updateAdminStatus: (id: string, data: { status: string; note?: string }) =>
    apiRequest(`/startups/admin/${id}/status`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  updateAdminNotes: (id: string, data: { adminNotes?: string; assignedTo?: string }) =>
    apiRequest(`/startups/admin/${id}/notes`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  updateAdminPublish: (id: string, data: { published: boolean; publishedCategory: string; publicProfile: any }) =>
    apiRequest(`/startups/admin/${id}/publish`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
};
