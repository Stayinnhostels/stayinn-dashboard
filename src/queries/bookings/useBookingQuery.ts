import { useQuery } from "@tanstack/react-query";
import { getBookingApi, getBookingIdDocumentsApi } from "@/api/bookings";
import { bookingKeys } from "@/queries/keys/booking.keys";
import { useAuthStore } from "@/stores/auth/auth.store";

export function useBookingQuery(id: string) {
  const token = useAuthStore((s) => s.token);

  return useQuery({
    queryKey: bookingKeys.detail(id),
    queryFn: () => {
      if (!token) throw new Error("You must be signed in");
      return getBookingApi(token, id);
    },
    enabled: Boolean(token && id),
    staleTime: 0,
  });
}

/** ID photos, loaded only when needed (e.g. the Edit booking dialog is open). */
export function useBookingIdDocumentsQuery(id: string, enabled = true) {
  const token = useAuthStore((s) => s.token);
  return useQuery({
    queryKey: bookingKeys.idDocuments(id),
    queryFn: () => {
      if (!token) throw new Error("You must be signed in");
      return getBookingIdDocumentsApi(token, id);
    },
    enabled: Boolean(token && id && enabled),
    staleTime: 0,
  });
}
