import { apiRequest } from "@/lib/http";

export const msmeAPI = {
  onboard: (msmeData: any) =>
    apiRequest("/msme", {
      method: "POST",
      body: JSON.stringify(msmeData),
    }),

  getAll: () => apiRequest("/msme"),

  getMyProfile: () => apiRequest("/msme/my-profile"),

  getDetails: (id: string) => apiRequest(`/msme/${id}`),

  update: (id: string, msmeData: any) =>
    apiRequest(`/msme/${id}`, {
      method: "PUT",
      body: JSON.stringify(msmeData),
    }),

  createSupportRequest: (msmeId: string, requestData: any) =>
    apiRequest(`/msme/${msmeId}/support`, {
      method: "POST",
      body: JSON.stringify(requestData),
    }),

  getSupportRequests: (msmeId: string) => apiRequest(`/msme/${msmeId}/support`),

  getSupportRequestDetails: (requestId: string) => apiRequest(`/msme/support/${requestId}`),

  updateSupportRequest: (requestId: string, updateData: any) =>
    apiRequest(`/msme/support/${requestId}`, {
      method: "PUT",
      body: JSON.stringify(updateData),
    }),
};
