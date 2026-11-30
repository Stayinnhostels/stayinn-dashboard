import { apiFetch } from "@/api/apiFetch";

export type BookingIdDocuments = { front: string; back: string; b_form: string };

/** ID photos for one booking (data URLs, "" when none). */
export async function getBookingIdDocumentsApi(token: string, id: string): Promise<BookingIdDocuments> {
  const data = await apiFetch<BookingIdDocuments & { success: boolean }>(
    `/api/v1/bookings/${encodeURIComponent(id)}/id-documents`,
    { token },
  );
  return { front: data.front ?? "", back: data.back ?? "", b_form: data.b_form ?? "" };
}
