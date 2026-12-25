import { apiRequest } from "@/lib/http";

export const bookingsAPI = {
  create: (bookingData: any) =>
    apiRequest("/bookings", {
      method: "POST",
      body: JSON.stringify(bookingData),
    }),

  getMyBookings: () => apiRequest("/bookings/my-bookings"),

  getAll: () => apiRequest("/bookings"),

  updateStatus: (id: string, status: any) =>
    apiRequest(`/bookings/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(status),
    }),
};
