import type { BookingOnClosedDay, BookingSettings } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

export const settingsAPI = {
  booking: (): Promise<{ settings: BookingSettings }> => apiRequest("/settings/booking"),
  updateBooking: (
    settings: BookingSettings,
  ): Promise<{ settings: BookingSettings; affectedBookings: BookingOnClosedDay[] }> =>
    apiRequest("/settings/booking", { method: "PUT", body: JSON.stringify(settings) }),
};
