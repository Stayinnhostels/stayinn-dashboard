import { apiFetch } from "@/api/apiFetch";
import type { Booking } from "@/types/domain/booking.types";

export type CreateManualBookingInput = {
  room_id: string;
  guest_name: string;
  guest_email?: string;
  guest_phone: string;
  guest_cnic?: string;
  guest_cnic_image_front?: string;
  /** Returning guest: reuse ID photos from this earlier booking when none are uploaded. */
  reuse_id_from_booking_id?: string;
  guest_cnic_image_back?: string;
  guest_b_form_image?: string;
  guest_father_name?: string;
  guest_gender?: "male" | "female" | "other" | "";
  guest_guardian_contact?: string;
  guest_permanent_address?: string;
  guest_company?: string;
  guest_institution?: string;
  resident_type?: "student" | "employee" | "other" | "";
  /** Channel */
  source?: string;
  seats_booked: number;
  stay_unit?: "month" | "night";
  months?: number;
  nights?: number;
  months_to_pay?: number;
  /** full = charge whole arrival month; prorate = remaining days only; custom = first_month_amount */
  billing_cycle?: "calendar" | "check_in";
  first_month_billing?: "full" | "prorate" | "custom";
  /** Arrival-month charge for custom (any amount, above or below prorated) */
  first_month_amount?: number;
  nightly_rate?: number;
  move_in: string;
  notes?: string;
  total_amount?: number;
  security_amount?: number;
  security_returnable?: number;
  price_per_seat?: number;
  currency?: "pkr" | "usd";
  /** Figma 05 walk-in */
  status?: "confirmed" | "checked_in";
  seat_label?: string;
  expected_arrival_time?: string;
  id_type?: "cnic" | "b_form" | "passport";
  guest_passport?: string;
  guest_guardian_name?: string;
  payment_method?: "cash" | "card" | "bank_transfer" | "jazzcash" | "easypaisa";
  amount_received?: number;
  amount_includes_security?: boolean;
  /** Booking modal "Rent · Paid / Unpaid". */
  rent_collected?: boolean;
  /** Booking modal "Security · Paid / Unpaid". */
  security_collected?: boolean;
};

type PostManualBookingResponse = {
  success: boolean;
  message?: string;
  booking: Booking;
};

export async function postManualBookingApi(token: string, input: CreateManualBookingInput) {
  const data = await apiFetch<PostManualBookingResponse>("/api/v1/bookings/manual", {
    method: "POST",
    token,
    body: JSON.stringify(input),
  });
  if (!data.success || !data.booking) {
    throw new Error(data.message ?? "Could not add member");
  }
  return data.booking;
}
