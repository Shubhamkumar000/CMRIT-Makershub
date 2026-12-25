import type { BookingSettings } from "@makershub/shared";
import { apiRequest } from "@/lib/http";

export const settingsAPI = {
  booking: (): Promise<{ settings: BookingSettings }> => apiRequest("/settings/booking"),
  updateBooking: (settings: BookingSettings): Promise<{ settings: BookingSettings }> =>
    apiRequest("/settings/booking", { method: "PUT", body: JSON.stringify(settings) }),
};
