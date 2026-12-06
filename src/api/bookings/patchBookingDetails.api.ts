import { apiFetch } from "@/api/apiFetch";
import type { Booking } from "@/types/domain/booking.types";

export type UpdateBookingDetailsInput = {
  /** Move bed (Figma 05.07), e.g. "Bed 4". */
  seat_label?: string;
  guest_name?: string;
  guest_email?: string;
  guest_phone?: string;
  guest_company?: string;
  guest_institution?: string;
  resident_type?: "student" | "employee" | "other" | "";
  source?: string;
  notes?: string;
  move_in?: string;
  check_out?: string;
  /** Switch monthly ↔ nightly; backend rebuilds rent ledger and totals. */
  stay_unit?: "month" | "night";
  months?: number;
  nights?: number;
  clear_nights?: boolean;
  seats_booked?: number;
  price_per_seat?: number;
  total_amount?: number;
  recalculate_total?: boolean;
  /** Nightly stays already paid: paid amount follows the new total, or stays as recorded. */
  paid_rent?: "match" | "keep";
  expected_arrival_time?: string | null;
  guest_gender?: "male" | "female" | "other" | "";
  id_type?: "cnic" | "b_form" | "passport" | "";
  guest_cnic?: string;
  guest_passport?: string;
  guest_father_name?: string;
  guest_guardian_name?: string;
  guest_guardian_contact?: string;
  guest_permanent_address?: string;
  /** Data URL; "" removes the photo; omit to keep it. */
  guest_cnic_image_front?: string;
  guest_cnic_image_back?: string;
  guest_b_form_image?: string;
  payment_method?: "cash" | "card" | "bank_transfer" | "jazzcash" | "easypaisa" | "";
  security_required?: number;
  security_returnable?: number | null;
  security_payer_name?: string;
  security_payer_relation?: string;
  security_payer_phone?: string;
};

type PatchBookingDetailsResponse = {
  success: boolean;
  message?: string;
  booking: Booking;
};

export async function patchBookingDetailsApi(
  token: string,
  id: string,
  input: UpdateBookingDetailsInput,
) {
  const data = await apiFetch<PatchBookingDetailsResponse>(
    `/api/v1/bookings/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      token,
      body: JSON.stringify(input),
    },
  );
  if (!data.success || !data.booking) {
    throw new Error(data.message ?? "Could not update booking details");
  }
  return data.booking;
}
