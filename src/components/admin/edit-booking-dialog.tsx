import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, ArrowRightLeft, CalendarDays, Clock, Loader2, Minus, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { GlassButton, GlassCheckbox, Tag } from "@/components/glass";
import { Banner, DropZone, FieldLabel, InputShell, Section, SegmentedField, StepBtn, TextField } from "@/components/admin/walk-in/walk-in-modal";
import { ChangeRoomDialog } from "@/components/admin/change-room-dialog";
import { cn } from "@/lib/utils";
import { useBookingIdDocumentsQuery, useUpdateBookingDetailsMutation } from "@/queries/bookings";
import type { UpdateBookingDetailsInput } from "@/api/bookings/patchBookingDetails.api";
import { formatMoney, normalizeMoneyCurrency } from "@/lib/payments";
import type { Booking } from "@/types/domain/booking.types";
import type { ResidentType } from "@/types/domain/resident.types";

type Props = {
  booking: Booking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type StayUnit = "month" | "night";
type Gender = "male" | "female" | "other" | "";
type IdType = "cnic" | "b_form" | "passport";
type PayMethod = NonNullable<UpdateBookingDetailsInput["payment_method"]>;

const PAY_METHODS: [PayMethod, string][] = [["cash", "Cash"], ["card", "Card"], ["bank_transfer", "Bank transfer"], ["jazzcash", "JazzCash"], ["easypaisa", "Easypaisa"]];
const PAYER_RELATIONS: [string, string][] = [["", "—"], ["self", "Self"], ["father", "Father"], ["mother", "Mother"], ["brother", "Brother"], ["sister", "Sister"], ["guardian", "Guardian"], ["spouse", "Spouse"], ["company", "Company"], ["other", "Other"]];

/** Values for the identity / deposit fields, read from the booking. */
function extraFrom(b: Booking) {
  const idType: IdType = b.id_type === "passport" || b.id_type === "b_form" ? b.id_type : "cnic";
  return {
    gender: (b.guest_gender ?? "") as Gender,
    idType,
    idNumber: (idType === "passport" ? b.guest_passport : b.guest_cnic) ?? "",
    father: b.guest_father_name ?? "",
    address: b.guest_permanent_address ?? "",
    emName: b.guest_guardian_name ?? "",
    emPhone: b.guest_guardian_contact ?? "",
    arrival: b.expected_arrival_time ?? "",
    seatLabel: b.seat_label ?? "",
    payMethod: (b.payment_method ?? "") as PayMethod,
    depositAgreed: String(b.security_required ?? b.security_amount ?? ""),
    depositReturnable: b.security_returnable != null ? String(b.security_returnable) : "",
    payerName: b.security_payer_name ?? "",
    payerRelation: b.security_payer_relation ?? "",
    payerPhone: b.security_payer_phone ?? "",
  };
}
type Extra = ReturnType<typeof extraFrom>;

function addMonthsIso(iso: string, months: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  dt.setMonth(dt.getMonth() + months);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function addDaysIso(iso: string, days: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function EditBookingDialog({ booking, open, onOpenChange }: Props) {
  const updateDetails = useUpdateBookingDetailsMutation();
  const isCancelled = booking.status === "cancelled";
  const cur = normalizeMoneyCurrency(booking.currency);

  const [guestName, setGuestName] = useState(booking.guest_name);
  const [guestEmail, setGuestEmail] = useState(booking.guest_email);
  const [guestPhone, setGuestPhone] = useState(booking.guest_phone);
  const [source, setSource] = useState(booking.source ?? "");
  const [residentType, setResidentType] = useState<ResidentType>(booking.resident_type || "employee");
  const [company, setCompany] = useState(booking.guest_company ?? "");
  const [institution, setInstitution] = useState(booking.guest_institution ?? "");
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [stayUnit, setStayUnit] = useState<StayUnit>(
    booking.stay_unit === "night" ? "night" : "month",
  );
  const [moveIn, setMoveIn] = useState(booking.move_in?.slice(0, 10) ?? "");
  const [checkOut, setCheckOut] = useState(booking.check_out?.slice(0, 10) ?? "");
  const [months, setMonths] = useState(String(booking.months ?? 1));
  const [nights, setNights] = useState(String(booking.nights ?? 1));
  const [seats, setSeats] = useState(String(booking.seats_booked ?? 1));
  const [pricePerSeat, setPricePerSeat] = useState(String(booking.price_per_seat ?? 0));
  const [totalAmount, setTotalAmount] = useState(String(booking.total_amount ?? 0));
  /** Nightly stay already paid and the total changes: does the paid amount follow the new total? */
  const [paidRent, setPaidRent] = useState<"match" | "keep">("match");
  const [autoTotal, setAutoTotal] = useState(true);
  const [overrideCheckOut, setOverrideCheckOut] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [extra, setExtra] = useState<Extra>(() => extraFrom(booking));
  const setX = <K extends keyof Extra>(k: K, v: Extra[K]) => setExtra((x) => ({ ...x, [k]: v }));
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const docs = useBookingIdDocumentsQuery(booking.id, open);
  const docFront = extra.idType === "b_form" ? (docs.data?.b_form ?? "") : (docs.data?.front ?? "");
  const docBack = docs.data?.back ?? "";
  const bodyRef = useRef<HTMLDivElement>(null);

  const isNightStay = stayUnit === "night";
  const originalStayUnit: StayUnit = booking.stay_unit === "night" ? "night" : "month";

  useEffect(() => {
    if (!open) return;
    setGuestName(booking.guest_name);
    setGuestEmail(booking.guest_email);
    setGuestPhone(booking.guest_phone);
    setSource(booking.source ?? "");
    setResidentType(booking.resident_type || "employee");
    setCompany(booking.guest_company ?? "");
    setInstitution(booking.guest_institution ?? "");
    setNotes(booking.notes ?? "");
    setStayUnit(booking.stay_unit === "night" ? "night" : "month");
    setMoveIn(booking.move_in?.slice(0, 10) ?? "");
    setCheckOut(booking.check_out?.slice(0, 10) ?? "");
    setMonths(String(Math.max(1, booking.months ?? 1)));
    setNights(String(Math.max(1, booking.nights ?? 1)));
    setSeats(String(booking.seats_booked ?? 1));
    setPricePerSeat(String(booking.price_per_seat ?? 0));
    setTotalAmount(String(booking.total_amount ?? 0));
    setAutoTotal(true);
    setOverrideCheckOut(false);
    setShowErrors(false);
    setExtra(extraFrom(booking));
  }, [open, booking]);

  // Load the photos on file once they arrive (and when the ID type picks a different slot).
  useEffect(() => {
    if (!open || !docs.data) return;
    setFront(docFront);
    setBack(docBack);
  }, [open, docs.data, docFront, docBack]);

  function handleStayUnitChange(next: StayUnit) {
    if (next === stayUnit) return;
    setStayUnit(next);
    setOverrideCheckOut(false);
    setAutoTotal(true);
    if (next === "night") {
      // Sensible short-stay defaults when converting from monthly
      if (originalStayUnit === "month") {
        setNights("1");
        if (!Number.isFinite(Number.parseFloat(pricePerSeat)) || Number(pricePerSeat) <= 0) {
          setPricePerSeat("1500");
        }
      } else if (!Number.isFinite(Number.parseInt(nights, 10)) || Number(nights) < 1) {
        setNights("1");
      }
    } else {
      if (originalStayUnit === "night") {
        setMonths("1");
      } else if (!Number.isFinite(Number.parseInt(months, 10)) || Number(months) < 1) {
        setMonths("1");
      }
    }
  }

  const seatsNum = Number.parseInt(seats, 10);
  const monthsNum = Number.parseInt(months, 10);
  const nightsNum = Number.parseInt(nights, 10);
  const priceNum = Number.parseFloat(pricePerSeat);

  const derivedCheckOut = useMemo(() => {
    if (!moveIn || !/^\d{4}-\d{2}-\d{2}$/.test(moveIn)) return "";
    if (isNightStay) {
      if (!Number.isFinite(nightsNum) || nightsNum < 1) return "";
      return addDaysIso(moveIn, nightsNum);
    }
    if (!Number.isFinite(monthsNum) || monthsNum < 1) return "";
    return addMonthsIso(moveIn, monthsNum);
  }, [moveIn, isNightStay, nightsNum, monthsNum]);

  const previewTotal = useMemo(() => {
    if (!Number.isFinite(priceNum) || !Number.isFinite(seatsNum) || seatsNum < 1) return null;
    const units = isNightStay
      ? seatsNum * (Number.isFinite(nightsNum) && nightsNum >= 1 ? nightsNum : 0)
      : seatsNum * (Number.isFinite(monthsNum) && monthsNum >= 1 ? monthsNum : 0);
    if (units <= 0) return null;
    return Math.round(priceNum * units * 100) / 100;
  }, [priceNum, seatsNum, isNightStay, nightsNum, monthsNum]);

  useEffect(() => {
    if (!autoTotal || previewTotal == null) return;
    setTotalAmount(String(previewTotal));
  }, [autoTotal, previewTotal]);

  useEffect(() => {
    if (overrideCheckOut || !derivedCheckOut) return;
    setCheckOut(derivedCheckOut);
  }, [overrideCheckOut, derivedCheckOut]);

  const paidSoFar = Number(booking.paid_total ?? 0);
  const newTotalNum = Number(totalAmount);
  const askPaidRent =
    !isCancelled &&
    isNightStay &&
    stayUnit === originalStayUnit &&
    paidSoFar > 0 &&
    Number.isFinite(newTotalNum) &&
    newTotalNum !== Number(booking.total_amount ?? 0);

  const canSave =
    guestName.trim().length > 0 &&
    guestEmail.trim().includes("@") &&
    guestPhone.trim().length >= 5 &&
    moveIn.length === 10 &&
    checkOut.length === 10 &&
    Number.isFinite(seatsNum) &&
    seatsNum >= 1 &&
    (isNightStay
      ? Number.isFinite(nightsNum) && nightsNum >= 1
      : Number.isFinite(monthsNum) && monthsNum >= 1) &&
    Number.isFinite(priceNum) &&
    priceNum >= 0 &&
    Number.isFinite(Number(totalAmount)) &&
    Number(totalAmount) >= 0 &&
    (residentType !== "employee" || company.trim().length > 0) &&
    (residentType !== "student" || institution.trim().length > 0) &&
    !(!isCancelled && !isNightStay && extra.depositReturnable !== "" && !(Number(extra.depositReturnable) <= Number(extra.depositAgreed || 0)));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) {
      setShowErrors(true);
      requestAnimationFrame(() => bodyRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }

    const input: Parameters<typeof updateDetails.mutate>[0]["input"] = {
      guest_name: guestName.trim(),
      guest_email: guestEmail.trim(),
      guest_phone: guestPhone.trim(),
      source: source.trim() || undefined,
      resident_type: residentType,
      guest_company: company.trim(),
      guest_institution: institution.trim(),
      notes: notes.trim(),
    };

    Object.assign(input, extraInput());

    if (!isCancelled) {
      input.move_in = moveIn;
      input.seats_booked = seatsNum;
      input.price_per_seat = priceNum;
      input.total_amount = Number(totalAmount);
      input.recalculate_total = false;
      if (askPaidRent) input.paid_rent = paidRent;
      input.stay_unit = stayUnit;
      if (isNightStay) {
        input.nights = nightsNum;
      } else {
        input.months = monthsNum;
        input.clear_nights = true;
      }
      if (overrideCheckOut && checkOut) {
        input.check_out = checkOut;
      }
    }

    updateDetails.mutate(
      { id: booking.id, input },
      {
        onSuccess: () => {
          toast.success(
            stayUnit !== originalStayUnit
              ? `Booking switched to ${stayUnit === "night" ? "nightly" : "monthly"} stay`
              : "Booking updated",
          );
          onOpenChange(false);
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "Update failed"),
      },
    );
  }

  function extraInput(): UpdateBookingDetailsInput {
    const o = extraFrom(booking);
    const x = extra;
    const out: UpdateBookingDetailsInput = {};
    const t = (v: string) => v.trim();
    if (x.gender !== o.gender) out.guest_gender = x.gender;
    if (x.idType !== o.idType || t(x.idNumber) !== t(o.idNumber)) {
      out.id_type = x.idType;
      if (x.idType === "passport") out.guest_passport = t(x.idNumber).toUpperCase();
      else out.guest_cnic = t(x.idNumber);
    }
    if (t(x.father) !== t(o.father)) out.guest_father_name = t(x.father);
    if (t(x.address) !== t(o.address)) out.guest_permanent_address = t(x.address);
    if (t(x.emName) !== t(o.emName)) out.guest_guardian_name = t(x.emName);
    if (t(x.emPhone) !== t(o.emPhone)) out.guest_guardian_contact = t(x.emPhone);
    if (x.payMethod !== o.payMethod) out.payment_method = x.payMethod;
    if (docs.data) {
      if (x.idType === "b_form") {
        if (front !== docs.data.b_form) out.guest_b_form_image = front;
      } else {
        if (front !== docs.data.front) out.guest_cnic_image_front = front;
        if (x.idType === "cnic" && back !== docs.data.back) out.guest_cnic_image_back = back;
      }
    }
    if (!isCancelled) {
      if (x.arrival !== o.arrival) out.expected_arrival_time = x.arrival || null;
      if (t(x.seatLabel) !== t(o.seatLabel)) out.seat_label = t(x.seatLabel);
      if (!isNightStay) {
        if (x.depositAgreed !== o.depositAgreed && x.depositAgreed !== "") out.security_required = Number(x.depositAgreed);
        if (x.depositReturnable !== o.depositReturnable) out.security_returnable = x.depositReturnable === "" ? null : Number(x.depositReturnable);
        if (t(x.payerName) !== t(o.payerName)) out.security_payer_name = t(x.payerName);
        if (x.payerRelation !== o.payerRelation) out.security_payer_relation = x.payerRelation;
        if (t(x.payerPhone) !== t(o.payerPhone)) out.security_payer_phone = t(x.payerPhone);
      }
    }
    return out;
  }

  const errors: Record<string, string> = {};
  if (!guestName.trim()) errors.name = "Guest name is required";
  if (!guestEmail.trim().includes("@")) errors.email = "Enter a valid email";
  if (guestPhone.trim().length < 5) errors.phone = "Enter a phone number";
  if (residentType === "employee" && !company.trim()) errors.company = "Company name is required";
  if (residentType === "student" && !institution.trim()) errors.institution = "Institution name is required";
  const depAgreedNum = Number(extra.depositAgreed || 0);
  if (!isCancelled && !isNightStay) {
    if (extra.depositAgreed !== "" && !Number.isFinite(depAgreedNum)) errors.deposit = "Enter an amount";
    if (extra.depositReturnable !== "" && !(Number(extra.depositReturnable) <= depAgreedNum)) errors.returnable = "Cannot be more than the deposit";
  }
  if (!isCancelled) {
    if (moveIn.length !== 10) errors.moveIn = "Move-in is required";
    if (checkOut.length !== 10) errors.checkOut = "Check-out is required";
    if (!(Number.isFinite(priceNum) && priceNum >= 0)) errors.price = "Enter a price";
    if (!(Number.isFinite(Number(totalAmount)) && Number(totalAmount) >= 0)) errors.total = "Enter a total";
  }
  const errorCount = Object.keys(errors).length;
  const err = (k: string) => (showErrors ? errors[k] : undefined);
  const durNum = isNightStay ? nightsNum : monthsNum;
  const setDur = (n: number) => (isNightStay ? setNights(String(n)) : setMonths(String(n)));
  const roomLine = [booking.booking_code, booking.room_number != null ? `Room ${booking.room_number}` : booking.room_title, booking.seat_label].filter(Boolean).join(" · ");
  const pretty = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="glass-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[94svh] flex-col overflow-hidden rounded-t-[28px] font-geist text-ink outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[calc(100svh-48px)] md:w-[min(760px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px]"
        >
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-glass-divider px-6 py-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-tint text-brand-text [&_svg]:size-[18px]"><Pencil aria-hidden /></span>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <Dialog.Title className="text-hero text-ink">Edit booking</Dialog.Title>
                  {isCancelled ? <Tag tone="neutral" showDot>Cancelled · guest details only</Tag> : null}
                </div>
                <p className="truncate text-label text-ink-2">{[booking.guest_name, roomLine].filter(Boolean).join(" · ")}</p>
              </div>
              <Dialog.Close aria-label="Close" className="glass-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] text-ink outline-none hover:bg-glass-inset focus-visible:ring-2 focus-visible:ring-brand-border"><X className="size-[18px]" aria-hidden /></Dialog.Close>
            </div>

            <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 pt-4 pb-6">
              {!isCancelled ? (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[18px] border border-glass-divider bg-glass-inset px-[18px] py-3.5">
                  {[
                    [isNightStay ? "Rate / night" : "Rent / month", Number.isFinite(priceNum) ? formatMoney(priceNum * (Number.isFinite(seatsNum) ? seatsNum : 1), cur) : "—"],
                    ["Stay", `${Number.isFinite(durNum) ? durNum : "—"} ${isNightStay ? "night(s)" : "month(s)"} · ${Number.isFinite(seatsNum) ? seatsNum : "—"} seat(s)`],
                    ["Check-out", pretty(checkOut)],
                  ].map(([l, v]) => (
                    <div key={l} className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-label text-ink-3">{l}</span>
                      <span className="truncate text-body font-semibold text-ink">{v}</span>
                    </div>
                  ))}
                  <span className="flex-1" />
                  <div className="flex flex-col items-end">
                    <span className="text-label font-medium text-ink-2">Rent total</span>
                    <span className="text-kpi text-ink">{Number.isFinite(Number(totalAmount)) ? formatMoney(Number(totalAmount), cur) : "—"}</span>
                  </div>
                </div>
              ) : null}

              {showErrors && errorCount ? (
                <Banner tone="danger" icon={<AlertTriangle />}>Fix {errorCount} field{errorCount === 1 ? "" : "s"} before saving.</Banner>
              ) : null}

              <Section num={1} title="Guest">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="md:col-span-2"><TextField label="Guest name" required value={guestName} onChange={setGuestName} error={err("name")} /></div>
                  <TextField label="Email" required value={guestEmail} onChange={setGuestEmail} inputMode="email" placeholder="guest@email.com" error={err("email")} />
                  <TextField label="Phone" required value={guestPhone} onChange={setGuestPhone} inputMode="tel" placeholder="+92 300 1234567" error={err("phone")} />
                  <div className="md:col-span-2"><SegmentedField label="Gender" value={extra.gender} onChange={(v) => setX("gender", v as Gender)} options={[["male", "Male"], ["female", "Female"], ["other", "Other"]]} /></div>
                </div>
              </Section>

              <Section num={2} title="ID & emergency contact">
                <div className="grid gap-3 md:grid-cols-2">
                  <SegmentedField label="ID type" value={extra.idType} onChange={(v) => setX("idType", v as IdType)} options={[["cnic", "CNIC"], ["b_form", "B-Form"], ["passport", "Passport"]]} />
                  <TextField label={extra.idType === "cnic" ? "CNIC number" : extra.idType === "b_form" ? "B-Form number" : "Passport number"} value={extra.idNumber} onChange={(v) => setX("idNumber", v)} placeholder={extra.idType === "passport" ? "AB1234567" : "00000-0000000-0"} />
                  <TextField label="Father / husband name" value={extra.father} onChange={(v) => setX("father", v)} placeholder="Father / husband name" />
                  <TextField label="Permanent address" value={extra.address} onChange={(v) => setX("address", v)} placeholder="Home address" />
                  <TextField label="Emergency contact" value={extra.emName} onChange={(v) => setX("emName", v)} placeholder="Name" />
                  <TextField label="Emergency phone" value={extra.emPhone} onChange={(v) => setX("emPhone", v)} inputMode="tel" placeholder="+92 3__ _______" />
                </div>
                <div className="flex flex-col gap-2.5">
                  <span className="text-label font-medium text-ink-2">ID documents</span>
                  {docs.isLoading ? (
                    <span className="flex items-center gap-2 text-label text-ink-3"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading photos on file…</span>
                  ) : docs.isError ? (
                    <span className="text-label text-danger">Could not load the ID photos. They will be kept as they are.</span>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <DropZone label={extra.idType === "cnic" ? "CNIC front" : extra.idType === "b_form" ? "B-Form" : "Passport photo page"} value={front} onChange={setFront} />
                      {extra.idType === "cnic" ? <DropZone label="CNIC back" value={back} onChange={setBack} /> : null}
                    </div>
                  )}
                </div>
              </Section>

              <Section num={3} title="Occupation & channel">
                <SegmentedField label="Type" value={residentType || "employee"} onChange={(v) => setResidentType(v as ResidentType)} options={[["student", "Student"], ["employee", "Employee"], ["other", "Other"]]} />
                {residentType === "employee" ? <TextField label="Company name" required value={company} onChange={setCompany} placeholder="Employer or company" error={err("company")} /> : null}
                {residentType === "student" ? <TextField label="Institution name" required value={institution} onChange={setInstitution} placeholder="College, university, or institute" error={err("institution")} /> : null}
                <TextField label="Source / channel" value={source} onChange={setSource} placeholder="website, walk_in…" />
              </Section>

              {!isCancelled ? (
                <Section num={4} title="Room & stay">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                      <FieldLabel>Room</FieldLabel>
                      <div className="flex items-center gap-2">
                        <InputShell muted className="flex-1"><span className="truncate text-body text-ink-2">{booking.room_number != null ? `Room ${booking.room_number}` : booking.room_title || "—"}</span></InputShell>
                        <GlassButton type="button" variant="glass" onClick={() => setMoveOpen(true)}><ArrowRightLeft aria-hidden /> Change room</GlassButton>
                      </div>
                    </div>
                    <div className="min-w-[160px] flex-1"><TextField label="Bed(s)" value={extra.seatLabel} onChange={(v) => setX("seatLabel", v)} placeholder="e.g. Bed 4" /></div>
                    <label className="flex min-w-[140px] flex-col gap-1.5">
                      <FieldLabel>Arrival time</FieldLabel>
                      <InputShell icon={<Clock />}>
                        <input type="time" value={extra.arrival} onChange={(e) => setX("arrival", e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none [&::-webkit-calendar-picker-indicator]:hidden" />
                      </InputShell>
                    </label>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <SegmentedField label="Billing type" value={stayUnit} onChange={(v) => handleStayUnitChange(v as StayUnit)} options={[["month", "Monthly rent"], ["night", "Nightly / short visitor"]]} />
                    {stayUnit !== originalStayUnit ? (
                      <p className="text-label text-warning">Switching will recalculate check-out, rent total, and the payment ledger for this stay.</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-start gap-3">
                    <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                      <FieldLabel required>Move-in</FieldLabel>
                      <InputShell icon={<CalendarDays />} invalid={Boolean(err("moveIn"))}>
                        <input type="date" value={moveIn} onChange={(e) => setMoveIn(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} aria-invalid={err("moveIn") ? true : undefined} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none [&::-webkit-calendar-picker-indicator]:hidden" />
                      </InputShell>
                      {err("moveIn") ? <span className="text-label font-medium text-danger">{err("moveIn")}</span> : null}
                    </label>
                    <Stepper label={isNightStay ? "Nights" : "Months"} value={Number.isFinite(durNum) ? durNum : 1} min={1} max={isNightStay ? 60 : 24} onChange={setDur} />
                    <Stepper label="Seats" value={Number.isFinite(seatsNum) ? seatsNum : 1} min={1} max={20} onChange={(n) => setSeats(String(n))} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel required={overrideCheckOut}>{overrideCheckOut ? "Check-out" : "Check-out (auto)"}</FieldLabel>
                    <InputShell icon={<CalendarDays />} muted={!overrideCheckOut} invalid={Boolean(err("checkOut"))}>
                      <input type="date" value={checkOut} disabled={!overrideCheckOut} onChange={(e) => setCheckOut(e.target.value)} onClick={(e) => overrideCheckOut && e.currentTarget.showPicker?.()} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none disabled:cursor-default disabled:text-ink-2 [&::-webkit-calendar-picker-indicator]:hidden" />
                    </InputShell>
                    <label className="flex cursor-pointer items-center gap-2 text-label text-ink-2">
                      <GlassCheckbox checked={overrideCheckOut} onCheckedChange={setOverrideCheckOut} aria-label="Set check-out manually" /> Set check-out manually
                    </label>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <TextField label={isNightStay ? "Price per seat / night" : "Price per seat / month"} value={pricePerSeat} onChange={(v) => setPricePerSeat(v.replace(/[^\d.]/g, ""))} inputMode="decimal" error={err("price")} />
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel>Rent total</FieldLabel>
                      <InputShell muted={autoTotal} invalid={Boolean(err("total"))}>
                        <input value={totalAmount} disabled={autoTotal} inputMode="decimal" onChange={(e) => setTotalAmount(e.target.value.replace(/[^\d.]/g, ""))} aria-invalid={err("total") ? true : undefined} className="w-full bg-transparent text-body text-ink outline-none disabled:text-ink-2" />
                      </InputShell>
                      <label className="flex cursor-pointer items-center gap-2 text-label text-ink-2">
                        <GlassCheckbox checked={autoTotal} onCheckedChange={setAutoTotal} aria-label="Auto-calculate total" />
                        Auto-calculate total{previewTotal != null ? ` (${formatMoney(previewTotal, cur)})` : ""}
                      </label>
                    </div>
                  </div>
                  {askPaidRent ? (
                    <div role="radiogroup" aria-label="Paid amount" className="flex flex-col gap-2 rounded-[16px] border border-brand-border bg-brand-tint p-3.5">
                      <p className="text-body font-semibold text-ink">
                        {formatMoney(paidSoFar, cur)} was already paid. What should happen to the paid amount?
                      </p>
                      {([
                        ["match", `Mark the new total as paid (${formatMoney(newTotalNum, cur)})`, "The rent payment is changed to the new amount — Payments, collections and stats update with it."],
                        [
                          "keep",
                          `Keep ${formatMoney(paidSoFar, cur)} as paid`,
                          newTotalNum > paidSoFar
                            ? `The extra ${formatMoney(newTotalNum - paidSoFar, cur)} shows as balance due.`
                            : `The guest has paid ${formatMoney(paidSoFar - newTotalNum, cur)} more than the new total — refund it from Payments if needed.`,
                        ],
                      ] as const).map(([k, label, hint]) => (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={paidRent === k}
                          onClick={() => setPaidRent(k)}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-[12px] border px-3 py-2.5 text-left",
                            paidRent === k ? "border-brand bg-glass-3" : "border-glass-divider bg-glass-inset hover:border-glass-stroke",
                          )}
                        >
                          <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2", paidRent === k ? "border-brand" : "border-ink-3")}>
                            {paidRent === k ? <span className="size-2 rounded-full bg-brand" /> : null}
                          </span>
                          <span className="flex flex-col gap-0.5">
                            <span className="text-body font-medium text-ink">{label}</span>
                            <span className="text-label text-ink-2">{hint}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </Section>
              ) : null}

              {!isCancelled ? (
                <Section num={5} title={isNightStay ? "Payment" : "Security deposit & payment"}>
                  {!isNightStay ? (
                    <>
                      <div className="grid gap-3 md:grid-cols-2">
                        <TextField label="Agreed security deposit" value={extra.depositAgreed} onChange={(v) => setX("depositAgreed", v.replace(/[^\d.]/g, ""))} inputMode="decimal" error={err("deposit")} />
                        <TextField label="Returnable security (give back later)" value={extra.depositReturnable} onChange={(v) => setX("depositReturnable", v.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="Same as deposit" error={err("returnable")} />
                        <TextField label="Deposit paid by" value={extra.payerName} onChange={(v) => setX("payerName", v)} placeholder={booking.guest_name} />
                        <label className="flex flex-col gap-1.5">
                          <FieldLabel>Relation</FieldLabel>
                          <InputShell>
                            <select value={extra.payerRelation} onChange={(e) => setX("payerRelation", e.target.value)} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none">
                              {PAYER_RELATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                          </InputShell>
                        </label>
                        <TextField label="Payer phone" value={extra.payerPhone} onChange={(v) => setX("payerPhone", v)} inputMode="tel" placeholder="+92 3__ _______" />
                      </div>
                      <p className="text-label text-ink-3">
                        Collected so far: {formatMoney(booking.security_status === "not_paid" ? 0 : (booking.security_amount ?? 0), cur)}. To take or return deposit money, use the deposit actions on the booking page.
                      </p>
                    </>
                  ) : null}
                  <label className="flex flex-col gap-1.5 md:max-w-[50%]">
                    <FieldLabel>Payment method</FieldLabel>
                    <InputShell>
                      <select value={extra.payMethod} onChange={(e) => setX("payMethod", e.target.value as PayMethod)} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none">
                        <option value="">—</option>
                        {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </InputShell>
                  </label>
                  <p className="text-label text-ink-3">To change money received, edit or refund the payment on the booking page.</p>
                </Section>
              ) : null}

              <Section num={isCancelled ? 4 : 6} title="Notes">
                <div className="glass-2 rounded-[14px] px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-brand-border">
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Internal notes…" className="w-full resize-none bg-transparent text-body text-ink outline-none placeholder:text-ink-3" />
                </div>
              </Section>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-glass-divider px-6 py-4">
              <p className="min-w-0 flex-1 text-label text-ink-2">
                {showErrors && errorCount ? `${errorCount} field${errorCount === 1 ? "" : "s"} need attention` : "Changes apply to this booking only."}
              </p>
              <Dialog.Close asChild><GlassButton type="button" variant="ghost">Cancel</GlassButton></Dialog.Close>
              <GlassButton type="submit" disabled={updateDetails.isPending} className={cn(!canSave && "opacity-60")}>
                {updateDetails.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Pencil aria-hidden />} {updateDetails.isPending ? "Saving…" : "Save changes"}
              </GlassButton>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
      <ChangeRoomDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        bookingId={booking.id}
        currentRoomId={booking.room_id}
        currentRoomTitle={booking.room_title}
        seatsBooked={booking.seats_booked}
        hostelId={booking.hostel_id}
        bookingStatus={booking.status}
      />
    </Dialog.Root>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel required>{label}</FieldLabel>
      <div className="glass-2 flex h-11 w-fit items-center gap-1 rounded-[14px] px-1">
        <StepBtn label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus /></StepBtn>
        <span className="w-10 text-center text-body font-semibold text-ink">{value}</span>
        <StepBtn label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus /></StepBtn>
      </div>
    </div>
  );
}
