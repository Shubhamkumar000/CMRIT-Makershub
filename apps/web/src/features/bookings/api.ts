import type {
  AdminBookingsQuery,
  BookingQuote,
  BookingView,
  CreateBookingInput,
  DayAvailability,
  UpdatePaymentInput,
} from "@makershub/shared";
import { apiRequest, toQueryString } from "@/lib/http";

export type AdminBookingsFilters = Partial<Omit<AdminBookingsQuery, "page">> & { page?: number };
export type AdminBookingsPage = { bookings: BookingView[]; total: number; page: number; pageSize: number };

export const bookingsAPI = {
  availability: (itemId: string, date: string): Promise<{ availability: DayAvailability }> =>
    apiRequest(`/bookings/availability?${toQueryString({ itemId, date })}`),
  quote: (input: CreateBookingInput): Promise<{ quote: BookingQuote }> =>
    apiRequest("/bookings/quote", { method: "POST", body: JSON.stringify(input) }),
  create: (input: CreateBookingInput): Promise<{ booking: BookingView }> =>
    apiRequest("/bookings", { method: "POST", body: JSON.stringify(input) }),
  mine: (): Promise<{ bookings: BookingView[] }> => apiRequest("/bookings/mine"),
  get: (id: string): Promise<{ booking: BookingView }> => apiRequest(`/bookings/${id}`),
  cancel: (id: string, reason?: string): Promise<{ booking: BookingView }> =>
    apiRequest(`/bookings/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }),
  listAll: (filters: AdminBookingsFilters): Promise<AdminBookingsPage> =>
    apiRequest(
      `/bookings?${toQueryString(Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v?.toString()])))}`,
    ),
  updatePayment: (id: string, input: UpdatePaymentInput): Promise<{ booking: BookingView }> =>
    apiRequest(`/bookings/${id}/payment`, { method: "PATCH", body: JSON.stringify(input) }),
};
