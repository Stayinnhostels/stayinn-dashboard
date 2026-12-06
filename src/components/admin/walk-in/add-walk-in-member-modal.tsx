import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, CalendarDays, Check, CreditCard, FileUp, Landmark, History, Loader2, Minus, Plus, Search, Smartphone, Sparkles, UserCheck, UserPlus, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { GlassButton, Tag } from "@/components/glass";
import { RoomThumbnail } from "@/components/admin/room-thumbnail";
import { ocrCnicApi } from "@/api/residents";
import { searchReturningGuestsApi } from "@/api/rooms/roomBeds.api";
import { useCreateManualBookingMutation } from "@/queries/bookings";
import { useHostelScope } from "@/lib/use-hostel-scope";
import { useAuthStore } from "@/stores/auth/auth.store";
import { securityDepositForSeats } from "@/lib/security-deposit";
import { cn } from "@/lib/utils";
import { showWalkInSuccessToast } from "./walk-in-toast";
import { CollectedRow, ReceiptsReady, type SavedPayment } from "./payment-collected";
import { Banner, DropZone, FieldLabel, InputShell, RoomPicker, Section, SegmentedField, StepBtn, TextField } from "./walk-in-modal";
import type { Room } from "@/types/domain/room.types";
import type { ReturningGuest } from "@/types/domain/room-beds.types";

const fmtShort = (k: string | null | undefined) =>
  k ? new Date(`${k}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/**
 * Figma 06.12–06.14 · Add walk-in member (Bookings page). Upload the CNIC first — name,
 * CNIC number, father name, gender and address are read from it (POST /residents/ocr-cnic).
 * Creates the booking through POST /bookings/manual with the full billing options.
 */

type Method = "cash" | "card" | "bank_transfer" | "jazzcash" | "easypaisa";
type Cur = "pkr" | "usd";
const METHODS: { key: Method; label: string; icon: React.ReactNode }[] = [
  { key: "cash", label: "Cash", icon: <Wallet /> },
  { key: "card", label: "Card", icon: <CreditCard /> },
  { key: "bank_transfer", label: "Bank transfer", icon: <Landmark /> },
  { key: "jazzcash", label: "JazzCash", icon: <Smartphone /> },
  { key: "easypaisa", label: "Easypaisa", icon: <Smartphone /> },
];
const pad = (n: number) => String(n).padStart(2, "0");
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const parse = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const digits = (s: string) => s.replace(/\D/g, "");
const phoneOk = (v: string) => {
  const d = digits(v);
  return d.startsWith("92") ? d.length === 12 : d.startsWith("0") ? d.length === 11 : d.length >= 10 && d.length <= 15;
};

export function AddWalkInMemberModal({ open, onOpenChange, room: initialRoom = null }: { open: boolean; onOpenChange: (o: boolean) => void; room?: Room | null }) {
  const token = useAuthStore((s) => s.token);
  const navigate = useNavigate();
  const { hostelId } = useHostelScope();
  const create = useCreateManualBookingMutation();
  const bodyRef = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);

  const [room, setRoom] = useState<Room | null>(initialRoom);
  const [picking, setPicking] = useState(!initialRoom);
  const [search, setSearch] = useState("");
  const [cur, setCur] = useState<Cur>("pkr");
  const [useBForm, setUseBForm] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [bForm, setBForm] = useState("");
  const [pdf, setPdf] = useState("");
  const [pdfName, setPdfName] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  /** Text layer from a digital CNIC PDF — sent with the images so OCR is more accurate. */
  const [pdfText, setPdfText] = useState<{ front?: string; back?: string }>({});
  const [ocrBusy, setOcrBusy] = useState(false);
  const [auto, setAuto] = useState<string[]>([]);
  /** Returning guest found by phone / CNIC (prefilled from their last booking). */
  const [lookupQ, setLookupQ] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [returning, setReturning] = useState<ReturningGuest | null>(null);
  const [matches, setMatches] = useState<ReturningGuest[] | null>(null);
  const [name, setName] = useState("");
  const [cnic, setCnic] = useState("");
  const [father, setFather] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [guardian, setGuardian] = useState("");
  const [email, setEmail] = useState("");
  const [type, setType] = useState<"student" | "employee" | "other">("employee");
  const [org, setOrg] = useState("");
  const [unit, setUnit] = useState<"month" | "night">("month");
  const [moveIn, setMoveIn] = useState(todayKey());
  const [seats, setSeats] = useState(1);
  const [length, setLength] = useState(1);
  const [billing, setBilling] = useState<"full" | "prorate">("full");
  /** Prorated arrival-month charge typed by the admin (empty = use the worked-out amount). */
  const [firstInput, setFirstInput] = useState("");
  const [payNow, setPayNow] = useState(1);
  const [negRent, setNegRent] = useState(false);
  const [rentInput, setRentInput] = useState("");
  /** Daily guest: rate per seat per night, and an optional typed total (empty = rate × seats × nights). */
  const [nightInput, setNightInput] = useState("");
  const [nightTotalInput, setNightTotalInput] = useState("");
  const [negSec, setNegSec] = useState(false);
  const [secInput, setSecInput] = useState("");
  const [retOn, setRetOn] = useState(false);
  const [retInput, setRetInput] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  /** Rent / security taken at the desk now (Paid) or still owed (Unpaid). */
  const [rentPaid, setRentPaid] = useState(false);
  const [received, setReceived] = useState("");
  const [secPaid, setSecPaid] = useState(false);
  const [saved, setSaved] = useState<SavedPayment | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRoom(initialRoom);
    setPicking(!initialRoom);
    setUseBForm(false); setFront(""); setBack(""); setBForm(""); setPdf(""); setPdfName(""); setPdfText({}); setAuto([]);
    setLookupQ(""); setReturning(null); setMatches(null);
    setName(""); setCnic(""); setFather(""); setGender("male"); setAddress(""); setPhone(""); setGuardian(""); setEmail("");
    setType("employee"); setOrg(""); setUnit("month"); setMoveIn(todayKey()); setSeats(1); setLength(1);
    setBilling("full"); setFirstInput(""); setPayNow(1); setNegRent(false); setRentInput(""); setNegSec(false); setSecInput(""); setRetOn(false); setRetInput("");
    setMethod("cash"); setRentPaid(false); setReceived(""); setSecPaid(false); setSaved(null); setShowErrors(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Read the CNIC once front (and back, for the address) are in.
  useEffect(() => {
    if (!token || useBForm || !front) return;
    let cancelled = false;
    setOcrBusy(true);
    ocrCnicApi(token, { front, back: back || undefined, front_text: pdfText.front || undefined, back_text: pdfText.back || undefined })
      .then((f) => {
        if (cancelled) return;
        const filled: string[] = [];
        if (f.name && !name) { setName(f.name); filled.push("name"); }
        if (f.cnic && !cnic) { setCnic(f.cnic); filled.push("cnic"); }
        if (f.father_name && !father) { setFather(f.father_name); filled.push("father"); }
        if (f.gender) setGender(f.gender);
        if (f.address && !address) { setAddress(f.address); filled.push("address"); }
        setAuto((a) => [...new Set([...a, ...filled])]);
      })
      .catch(() => {})
      .finally(() => !cancelled && setOcrBusy(false));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front, back, useBForm, token]);

  /** CNIC as a PDF: page 1 (or the top card) → front, page 2 (or the bottom card) → back. */
  async function pickPdf(f: File | undefined) {
    if (!f) return;
    if (f.size > 6_000_000) return void toast.error("PDF is too large (max 6 MB)");
    setPdfBusy(true);
    try {
      const { extractCnicPagesFromPdf } = await import("@/lib/extract-cnic-from-pdf");
      const [pages, dataUrl] = await Promise.all([
        extractCnicPagesFromPdf(f),
        new Promise<string>((res, rej) => {
          const rd = new FileReader();
          rd.onload = () => res(String(rd.result));
          rd.onerror = () => rej(new Error("Could not read the PDF"));
          rd.readAsDataURL(f);
        }),
      ]);
      setUseBForm(false);
      setAuto([]);
      setPdfText({ front: pages.front_text, back: pages.back_text });
      setFront(pages.front);
      setBack(pages.back);
      setPdf(dataUrl);
      setPdfName(f.name);
      if (!pages.back) toast.message("Only one side found in the PDF — add the CNIC back as a photo for the address.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not read the PDF");
    } finally {
      setPdfBusy(false);
    }
  }

  // ── Money ──
  const listRent = Number(cur === "usd" ? room?.price_per_night_usd ?? room?.price_per_night : room?.price_per_night_pkr) || 0;
  const listNightly = Number(cur === "usd" ? room?.visitor_nightly_rate_usd : room?.visitor_nightly_rate_pkr) || Math.round(listRent / 30);
  const nightly = nightInput !== "" && Number.isFinite(Number(nightInput)) ? Number(nightInput) : listNightly;
  const nightCalc = Math.round(nightly * seats * length * 100) / 100;
  const nightTotalCustom = nightTotalInput !== "" && Number.isFinite(Number(nightTotalInput));
  const nightTotal = nightTotalCustom ? Number(nightTotalInput) : nightCalc;
  const rent = negRent && Number(rentInput) > 0 ? Number(rentInput) : listRent;
  const monthly = rent * seats;
  const listSecurity = unit === "month" ? securityDepositForSeats(seats, cur) : 0;
  const security = unit === "month" ? (negSec && secInput !== "" ? Number(secInput) || 0 : listSecurity) : 0;
  const returnable = retOn && retInput !== "" ? Math.min(Number(retInput) || 0, security) : security;
  const mi = parse(moveIn);
  const dim = new Date(mi.getFullYear(), mi.getMonth() + 1, 0).getDate();
  const prorated = Math.round((monthly * (dim - mi.getDate() + 1)) / dim);
  const customFirst = firstInput === "" ? null : Number(firstInput);
  const proratedCharge = customFirst != null && Number.isFinite(customFirst) && customFirst >= 0 ? customFirst : prorated;
  const firstCharge = billing === "prorate" ? proratedCharge : monthly;
  const daysLeft = dim - mi.getDate() + 1;
  const fullStay = unit === "month" ? firstCharge + monthly * (length - 1) : nightTotal;
  const collectNow = unit === "month" ? firstCharge + monthly * Math.max(0, payNow - 1) + security : fullStay;
  /** Rent due now (months being paid now, or the whole stay for daily guests). */
  const rentDueNow = collectNow - security;
  const rentNum = !rentPaid ? 0 : received === "" ? rentDueNow : Number(received) || 0;
  const secNum = secPaid && unit === "month" ? security : 0;
  const receivedNum = rentNum + secNum;
  const balance = Math.max(0, collectNow - receivedNum);
  const monthName = mi.toLocaleDateString("en-GB", { month: "short" });
  const moveOut = useMemo(() => {
    const d = parse(moveIn);
    if (unit === "month") d.setMonth(d.getMonth() + length);
    else d.setDate(d.getDate() + length);
    return d;
  }, [moveIn, unit, length]);
  const fmtMoney = (n: number) => (cur === "usd" ? `$${n.toLocaleString("en-US")}` : `Rs ${Math.round(n).toLocaleString("en-US")}`);
  const newIdUploaded = useBForm ? Boolean(bForm) : Boolean(front || pdf);
  const reuseId = Boolean(returning?.has_id_images) && !newIdUploaded;
  const idUploaded = newIdUploaded || reuseId;

  // Search past guests as the admin types (name, phone or CNIC), debounced.
  useEffect(() => {
    const q = lookupQ.trim();
    const ok = q.replace(/\D/g, "").length >= 4 || q.replace(/[^\p{L}]/gu, "").length >= 2;
    if (!token || returning || !ok) {
      setMatches(null);
      setLookupBusy(false);
      return;
    }
    setLookupBusy(true);
    let live = true;
    const t = setTimeout(() => {
      searchReturningGuestsApi(token, q)
        .then((r) => live && setMatches(r))
        .catch(() => live && setMatches([]))
        .finally(() => live && setLookupBusy(false));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [lookupQ, token, returning]);

  function applyGuest(g: ReturningGuest) {
    setReturning(g);
    setMatches(null);
    setName(g.guest_name || "");
    setPhone(g.guest_phone || "");
    setEmail(g.guest_email || "");
    if (g.guest_gender === "male" || g.guest_gender === "female" || g.guest_gender === "other") setGender(g.guest_gender);
    if (g.id_type === "b_form") setUseBForm(true);
    setCnic(g.guest_cnic || "");
    setFather(g.guest_father_name || "");
    setAddress(g.guest_permanent_address || "");
    setGuardian(g.guest_guardian_contact || "");
    if (g.resident_type === "student" || g.resident_type === "employee" || g.resident_type === "other") {
      setType(g.resident_type);
      setOrg(g.resident_type === "student" ? g.guest_institution || "" : g.resident_type === "employee" ? g.guest_company || "" : "");
    }
  }
  function clearReturning() {
    setReturning(null);
    setLookupQ("");
    setName(""); setCnic(""); setFather(""); setAddress(""); setPhone(""); setGuardian(""); setEmail(""); setOrg("");
  }
  const freeSeats = room?.beds_available ?? 1;

  // ── Validation (Figma 06.14) ──
  const errors: Record<string, string> = {};
  if (!room) errors.room = "Pick a room";
  if (!name.trim()) errors.name = "Full name is required";
  if (!phone.trim()) errors.phone = "Phone is required";
  else if (!phoneOk(phone)) errors.phone = "Enter a 10-digit mobile number, e.g. +92 300 1234567";
  if (guardian.trim() && !phoneOk(guardian)) errors.guardian = "Enter a valid guardian number";
  if (cnic.trim() && digits(cnic).length !== 13) errors.cnic = "CNIC must be 13 digits: 00000-0000000-0";
  if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Enter a valid email";
  if (type === "employee" && !org.trim()) errors.org = "Company name is required";
  if (type === "student" && !org.trim()) errors.org = "Institution name is required";
  if (!moveIn) errors.moveIn = "Move-in is required";
  if (room && seats > Math.max(1, freeSeats)) errors.seats = `Only ${freeSeats} seat(s) available`;
  if (negRent && !(Number(rentInput) > 0)) errors.rent = "Enter the agreed monthly rent";
  if (unit === "night" && nightInput !== "" && !(Number(nightInput) >= 0)) errors.nightly = "Enter a valid nightly rate";
  if (unit === "night" && nightTotalInput !== "" && !(Number(nightTotalInput) >= 0)) errors.nightTotal = "Enter a valid total";
  if (unit === "month" && billing === "prorate" && customFirst != null && (!Number.isFinite(customFirst) || customFirst < 0)) errors.firstMonth = "Enter a valid amount";
  if (rentPaid && rentNum <= 0) errors.received = "Enter the rent received, or mark rent Unpaid";
  else if (rentNum > rentDueNow) errors.received = `Exceeds ${fmtMoney(rentDueNow)} rent due now — enter that or less`;
  const errorCount = Object.keys(errors).length;
  const err = (k: string) => (showErrors ? errors[k] : undefined);

  function submit(asReservation: boolean) {
    if (errorCount > 0 || !room) {
      setShowErrors(true);
      requestAnimationFrame(() => bodyRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    const cnicDigits = digits(cnic);
    const checkInNow = !asReservation && moveIn <= todayKey();
    create.mutate(
      {
        room_id: room.id,
        source: "walk_in",
        status: checkInNow ? "checked_in" : "confirmed",
        guest_name: name.trim(),
        guest_phone: phone.trim(),
        guest_email: email.trim() || undefined,
        guest_gender: gender,
        guest_father_name: father.trim() || undefined,
        guest_permanent_address: address.trim() || undefined,
        guest_guardian_contact: guardian.trim() || undefined,
        guest_cnic: cnicDigits.length === 13 ? `${cnicDigits.slice(0, 5)}-${cnicDigits.slice(5, 12)}-${cnicDigits.slice(12)}` : undefined,
        id_type: useBForm ? "b_form" : "cnic",
        ...(useBForm ? { guest_b_form_image: bForm || undefined } : { guest_cnic_image_front: front || undefined, guest_cnic_image_back: back || undefined }),
        ...(pdf ? { guest_cnic_pdf: pdf } : {}),
        ...(reuseId && returning ? { reuse_id_from_booking_id: returning.booking_id } : {}),
        resident_type: type,
        ...(type === "employee" ? { guest_company: org.trim() } : type === "student" ? { guest_institution: org.trim() } : {}),
        seats_booked: seats,
        stay_unit: unit,
        ...(unit === "month" ? { months: length, months_to_pay: payNow, first_month_billing: billing, ...(billing === "prorate" && customFirst != null && Number.isFinite(customFirst) ? { first_month_amount: customFirst } : {}) } : { nights: length, nightly_rate: nightly, ...(nightTotalCustom ? { total_amount: nightTotal } : {}) }),
        move_in: moveIn,
        currency: cur,
        ...(negRent ? { price_per_seat: rent } : {}),
        ...(unit === "month" ? { security_amount: security, security_returnable: returnable } : {}),
        payment_method: method,
        amount_received: receivedNum,
        amount_includes_security: secNum > 0,
        rent_collected: rentPaid,
        ...(unit === "month" ? { security_collected: secPaid } : {}),
      } as Parameters<typeof create.mutate>[0],
      {
        onSuccess: (booking) => {
          if (rentNum > 0 || secNum > 0) {
            // Paid → keep the modal open on the receipts step.
            setSaved({ bookingId: booking.id, guestName: name.trim(), rent: rentNum, security: secNum, heading: checkInNow ? "Member added" : "Reservation saved" });
          } else onOpenChange(false);
          showWalkInSuccessToast({
            guestName: name.trim(),
            roomLabel: room.room_number != null ? `Room ${room.room_number}` : room.title,
            status: checkInNow ? "checked_in" : "confirmed",
            detail: [receivedNum > 0 ? `paid ${fmtMoney(receivedNum)} ${METHODS.find((m) => m.key === method)?.label.toLowerCase()}` : "unpaid", idUploaded ? "ID saved" : "ID pending"].join(" · "),
          });
          if (!(rentNum > 0 || secNum > 0)) void navigate({ to: "/admin/bookings/$id", params: { id: booking.id } });
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add the member"),
      },
    );
  }

  const fieldEmpty: Record<string, string> = { name, cnic, father, address };
  const autoTag = (k: string) => (ocrBusy && !fieldEmpty[k] ? <span className="ml-auto flex items-center gap-1 text-label text-brand-text"><Loader2 className="size-3 animate-spin" aria-hidden />Reading…</span> : auto.includes(k) ? <span className="ml-auto flex items-center gap-1 rounded-full bg-brand-tint px-1.5 text-label text-brand-text"><Sparkles className="size-3" aria-hidden />Auto-filled</span> : null);
  const toggle = (on: boolean, set: (v: boolean) => void, label: string) => (
    <label className="flex cursor-pointer items-center gap-2.5 text-body text-ink">
      <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className={cn("relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors", on ? "bg-brand" : "bg-glass-inset ring-1 ring-glass-stroke")}>
        <span className={cn("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform", on && "translate-x-4")} />
      </button>
      {label}
    </label>
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content aria-describedby={undefined} className="glass-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[94svh] flex-col overflow-hidden rounded-t-[28px] font-geist text-ink outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[calc(100svh-48px)] md:w-[min(960px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px]">
          <div className="flex items-center gap-3 border-b border-glass-divider px-6 py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-tint text-brand-text [&_svg]:size-[18px]"><UserPlus aria-hidden /></span>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2"><Dialog.Title className="text-hero text-ink">Add walk-in member</Dialog.Title><Tag tone="brand" showDot>Channel · Walk-in (locked)</Tag></div>
              <p className="text-label text-ink-2">Upload the ID first — most details fill in automatically</p>
            </div>
            <Dialog.Close aria-label="Close" className="glass-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] text-ink outline-none hover:bg-glass-inset"><X className="size-[18px]" aria-hidden /></Dialog.Close>
          </div>

          {saved ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ReceiptsReady saved={saved} money={fmtMoney} doneLabel="Open booking" onDone={() => { onOpenChange(false); void navigate({ to: "/admin/bookings/$id", params: { id: saved.bookingId } }); }} />
            </div>
          ) : (<>
          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-4 pb-6">
            {/* Payment summary */}
            <div className="flex flex-col gap-3 rounded-[18px] border border-glass-divider bg-glass-inset px-[18px] py-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-eyebrow text-ink-2 uppercase">Payment summary</p>
                <span className="flex-1" />
                <Tag tone="brand" showDot>Walk-in</Tag>
                <Tag tone={idUploaded ? "success" : "warning"} showDot>{idUploaded ? "ID uploaded" : "ID pending"}</Tag>
                <Tag tone={receivedNum <= 0 ? "danger" : balance > 0 ? "warning" : "success"} showDot>{receivedNum <= 0 ? "Unpaid" : balance > 0 ? "Partial" : "Paid"}</Tag>
                <div role="radiogroup" aria-label="Currency" className="flex gap-0.5 rounded-[10px] border border-glass-divider bg-glass-inset p-[3px]">
                  {(["pkr", "usd"] as Cur[]).map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={cur === c} onClick={() => setCur(c)} className={cn("cursor-pointer rounded-[8px] px-2.5 py-[3px] text-label", cur === c ? "bg-brand-tint text-ink" : "text-ink-3")}>{c === "pkr" ? "PKR (Rs)" : "USD ($)"}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="grid min-w-0 flex-1 grid-cols-3 items-start gap-y-2.5 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
                  {[
                    [unit === "month" ? "Rent / month" : "Rate / night", unit === "month" ? (
                      <span className="flex flex-col items-start gap-1">
                        <span>{negRent && rent !== listRent ? <span className="mr-1 text-label font-normal text-ink-3 line-through">{listRent.toLocaleString("en-US")}</span> : null}{fmtMoney(rent)}</span>
                        {negRent && rent !== listRent ? <Tag tone="brand" showDot>Negotiated</Tag> : null}
                      </span>
                    ) : fmtMoney(nightly)],
                    ...(unit === "month" ? [[`${monthName} (${billing === "prorate" ? "prorated" : "full"})`, fmtMoney(firstCharge)]] : []),
                    [`Full stay (${length} ${unit === "month" ? "mo" : length === 1 ? "night" : "nights"})`, fmtMoney(fullStay)],
                    ...(unit === "month" ? [["Security (once)", fmtMoney(security)], ["Returnable", fmtMoney(returnable)]] : []),
                    ["Received", fmtMoney(receivedNum)],
                    ["Balance", fmtMoney(balance)],
                  ].map(([l, v], i) => (
                    <div key={String(l)} className={cn("flex min-w-0 flex-col gap-0.5 py-0.5 pr-2.5", i > 0 && "md:border-l md:border-glass-divider md:pl-3")}>
                      <span className="truncate text-[11px] leading-4 text-ink-3 md:whitespace-nowrap" title={String(l)}>{l}</span>
                      <span className="text-[13px] leading-5 font-semibold whitespace-nowrap text-ink">{room ? v : "—"}</span>
                    </div>
                  ))}
                </div>
                <div className="flex shrink-0 flex-col items-end border-l border-glass-divider pl-3.5">
                  <span className="text-label font-medium text-ink-2">Collect now</span>
                  <span className="text-kpi text-success">{room ? fmtMoney(collectNow) : "—"}</span>
                </div>
              </div>
              <p className="text-label text-ink-3">{monthName} charge + rent × (months − 1) + security deposit</p>
            </div>

            <div className="mt-4 flex flex-col gap-4">
              {showErrors && errorCount ? (
                <Banner tone="danger" icon={<AlertTriangle />} action={{ label: "Jump to first", onClick: () => bodyRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }) }}>
                  Fix {errorCount} field{errorCount === 1 ? "" : "s"} before adding this member.
                </Banner>
              ) : null}

              {/* Returning guest */}
              {returning ? (
                <div className="glass-2 flex items-center gap-3.5 rounded-[18px] p-4">
                  <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-tint text-body font-semibold text-brand-text">
                    {returning.guest_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    <span className="absolute -right-0.5 -bottom-0.5 flex size-[18px] items-center justify-center rounded-full border-2 border-glass-3 bg-success text-white [&_svg]:size-2.5">
                      <UserCheck aria-hidden />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-body font-semibold text-ink">{returning.guest_name}</span>
                      <Tag tone="success" showDot>Returning guest</Tag>
                      {returning.stays_count && returning.stays_count > 1 ? <span className="text-label text-ink-3">{returning.stays_count} stays</span> : null}
                    </div>
                    <p className="mt-0.5 text-label text-ink-2">
                      Last stay{returning.last_stay_detail?.room ? ` · ${returning.last_stay_detail.room}` : ""}
                      {returning.last_stay_detail?.move_in ? ` · ${fmtShort(returning.last_stay_detail.move_in)} – ${fmtShort(returning.last_stay_detail.check_out)}` : ""}
                      {returning.last_stay_detail ? ` · ${returning.last_stay_detail.stay_unit === "night" ? "Daily" : "Monthly"}` : ""}
                    </p>
                    <p className="mt-0.5 text-label text-ink-3">
                      Details filled in from their record. Choose monthly or daily below.
                      {returning.last_stay_detail?.status === "checked_in" || returning.last_stay_detail?.status === "confirmed" ? (
                        <span className="font-medium text-warning"> Their last booking is still active.</span>
                      ) : null}
                    </p>
                  </div>
                  <GlassButton variant="glass" size="sm" type="button" className="shrink-0" onClick={clearReturning}>
                    <X /> Not them?
                  </GlassButton>
                </div>
              ) : (
                <div className="glass-2 flex flex-col gap-3 rounded-[18px] p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-brand-tint text-brand-text [&_svg]:size-[18px]">
                      <History aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-body font-semibold text-ink">Stayed here before?</p>
                      <p className="text-label text-ink-2">Type a name, phone or CNIC. Matching guests appear below as you type.</p>
                    </div>
                  </div>
                  <InputShell icon={lookupBusy ? <Loader2 className="animate-spin" /> : <Search />}>
                    <input
                      value={lookupQ}
                      onChange={(e) => setLookupQ(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (matches?.length === 1) applyGuest(matches[0]); } }}
                      placeholder="Name, phone or CNIC"
                      aria-label="Search past guests by name, phone or CNIC"
                      className="w-full bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
                    />
                    {lookupQ ? (
                      <button type="button" aria-label="Clear search" onClick={() => setLookupQ("")} className="cursor-pointer text-ink-3 hover:text-ink [&_svg]:size-4">
                        <X />
                      </button>
                    ) : null}
                  </InputShell>
                  {matches && matches.length ? (
                    <ul className="flex flex-col gap-1.5" aria-label="Matching past guests">
                      {matches.map((g) => (
                        <li key={g.booking_id}>
                          <button
                            type="button"
                            onClick={() => applyGuest(g)}
                            className="group flex w-full cursor-pointer items-center gap-3 rounded-[14px] border border-glass-divider bg-glass-inset px-3 py-2.5 text-left transition-colors hover:border-brand-border hover:bg-brand-tint"
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-glass-3 text-label font-semibold text-ink">
                              {g.guest_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body font-semibold text-ink">{g.guest_name}</span>
                              <span className="block truncate text-label text-ink-2">
                                {[g.guest_phone, g.guest_cnic ? `CNIC ···${g.guest_cnic.replace(/\D/g, "").slice(-4)}` : null].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                            <span className="hidden shrink-0 flex-col items-end sm:flex">
                              <span className="text-label font-medium text-ink">
                                Last stay {g.last_stay_detail?.move_in ? fmtShort(g.last_stay_detail.move_in) : "—"}
                              </span>
                              <span className="text-label text-ink-3">
                                {g.last_stay_detail?.stay_unit === "night" ? "Daily" : "Monthly"}
                                {g.stays_count && g.stays_count > 1 ? ` · ${g.stays_count} stays` : ""}
                              </span>
                            </span>
                            <span className="shrink-0 rounded-full bg-glass-3 px-2.5 py-1 text-label font-semibold text-brand-text group-hover:bg-brand group-hover:text-white">
                              Use
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : matches && !lookupBusy ? (
                    <p className="rounded-[12px] border border-dashed border-glass-stroke px-3 py-2.5 text-label text-ink-2">
                      No past guest matches “{lookupQ.trim()}”. Fill in the details below for a new guest.
                    </p>
                  ) : null}
                </div>
              )}

              {/* 1 · Guest ID */}
              <Section num={1} title="Guest ID">
                <div className="-mt-1 flex items-center gap-3">
                  <p className={cn("flex flex-1 items-center gap-1.5 text-label", pdfBusy || ocrBusy || auto.length ? "text-brand-text" : "text-ink-2")}>
                    {ocrBusy || pdfBusy ? <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden /> : null}
                    {pdfBusy ? "Opening the PDF — placing front and back…" : ocrBusy ? "Reading the CNIC — name, CNIC number and address will fill in…" : auto.length ? `Read from CNIC · ${auto.length} field${auto.length === 1 ? "" : "s"} filled in. Check them before saving.` : useBForm ? "Upload the B-Form image." : "Upload front and back — name, CNIC number and address fill in automatically."}
                  </p>
                  <input ref={pdfRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { void pickPdf(e.target.files?.[0]); e.target.value = ""; }} />
                  <GlassButton variant="glass" size="sm" disabled={pdfBusy} title={pdfName || undefined} onClick={() => pdfRef.current?.click()}>
                    {pdfBusy ? <Loader2 className="animate-spin" /> : <FileUp />} {pdfBusy ? "Reading PDF…" : pdf ? "Replace PDF" : "Upload PDF"}
                  </GlassButton>
                </div>
                {reuseId ? (
                  <p className="flex items-center gap-2 rounded-[12px] border border-glass-divider bg-glass-inset px-3 py-2 text-label text-ink-2">
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-white [&_svg]:size-2.5"><Check aria-hidden /></span>
                    <span><span className="font-medium text-ink">ID on file will be reused.</span> Upload new photos only if their ID changed.</span>
                  </p>
                ) : null}
                {useBForm ? (
                  <DropZone label="B-Form" value={bForm} onChange={setBForm} />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <DropZone label="CNIC front" value={front} onChange={(v) => { setFront(v); if (!v) { setPdf(""); setPdfName(""); setPdfText({}); } }} scanning={ocrBusy} scanLabel="Reading CNIC…" />
                    <DropZone label="CNIC back (for address)" value={back} onChange={setBack} scanning={ocrBusy && Boolean(back)} scanLabel="Reading address…" />
                  </div>
                )}
                <button type="button" onClick={() => { setUseBForm((v) => !v); setAuto([]); }} className="mx-auto cursor-pointer text-[11px] font-semibold tracking-[0.88px] text-ink-3 uppercase hover:text-ink">
                  {useBForm ? "Use CNIC instead" : front ? "Re-scan · switch to B-Form" : "No CNIC? Use B-Form instead"}
                </button>
              </Section>

              {/* 2 · Guest details */}
              <Section num={2} title="Guest details">
                <div className="grid gap-3 md:grid-cols-2">
                  <LabeledText label="Full name" required tag={autoTag("name")} value={name} onChange={setName} placeholder="Guest name" error={err("name")} />
                  <LabeledText label="CNIC number" tag={autoTag("cnic")} value={cnic} onChange={setCnic} placeholder="00000-0000000-0" error={err("cnic")} />
                  <LabeledText label="Father / husband name" tag={autoTag("father")} value={father} onChange={setFather} placeholder="Father / husband name" />
                  <SegmentedField label="Gender" value={gender} onChange={(v) => setGender(v as typeof gender)} options={[["male", "Male"], ["female", "Female"], ["other", "Other"]]} />
                  <div className="md:col-span-2"><LabeledText label="Permanent address" tag={autoTag("address")} value={address} onChange={setAddress} placeholder="Type address if not read from CNIC back" /></div>
                  <TextField label="Phone" required value={phone} onChange={setPhone} placeholder="+92 300 1234567" inputMode="tel" error={err("phone")} />
                  <TextField label="Guardian number" value={guardian} onChange={setGuardian} placeholder="+92 300 1234567" inputMode="tel" error={err("guardian")} />
                  <div className="md:col-span-2"><TextField label="Email" value={email} onChange={setEmail} placeholder="guest@email.com" inputMode="email" error={err("email")} /></div>
                </div>
              </Section>

              {/* 3 · Occupation */}
              <Section num={3} title="Occupation & channel">
                <SegmentedField label="Type" value={type} onChange={(v) => { setType(v as typeof type); setOrg(""); }} options={[["student", "Student"], ["employee", "Employee"], ["other", "Other"]]} />
                {type !== "other" ? (
                  <TextField label={type === "employee" ? "Company name" : "Institution name"} required value={org} onChange={setOrg} placeholder={type === "employee" ? "Employer or company" : "School, college or university"} error={err("org")} />
                ) : null}
              </Section>

              {/* 4 · Stay */}
              <Section num={4} title="Stay">
                {picking || !room ? (
                  <RoomPicker hostelId={hostelId ?? undefined} search={search} onSearch={setSearch} selectedId={room?.id ?? null} onPick={(r) => { setRoom(r); setPicking(false); setSeats(1); }} />
                ) : (
                  <>
                    <div className="glass-2 flex items-center gap-2.5 rounded-[14px] py-2.5 pr-4 pl-3">
                      <span className="size-10 shrink-0 overflow-hidden rounded-[8px]"><RoomThumbnail images={room.images} iconClassName="size-4" /></span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="truncate text-body font-semibold text-ink">{room.room_number != null ? `Room ${room.room_number} · ` : ""}{room.title}</p>
                        <p className="truncate text-label text-ink-2">{[room.floor != null ? `Floor ${room.floor}` : null, `${freeSeats} of ${room.beds_total} seat${room.beds_total === 1 ? "" : "s"} available`].filter(Boolean).join(" · ")}</p>
                      </div>
                      <button type="button" onClick={() => setPicking(true)} className="cursor-pointer text-body font-semibold text-brand-text underline">Change</button>
                    </div>
                    <SegmentedField label="Stay type" value={unit} onChange={(v) => { setUnit(v as typeof unit); setLength(v === "month" ? 1 : 3); }} options={[["month", "Monthly member"], ["night", "Daily guest"]]} />
                    <div className="flex flex-wrap items-start gap-3">
                      <label className="flex min-w-[220px] flex-1 flex-col gap-1.5">
                        <FieldLabel required>Move-in</FieldLabel>
                        <InputShell icon={<CalendarDays />} invalid={Boolean(err("moveIn"))}>
                          <input type="date" value={moveIn} onChange={(e) => e.target.value && setMoveIn(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="w-full cursor-pointer bg-transparent text-body text-ink outline-none [&::-webkit-calendar-picker-indicator]:hidden" />
                        </InputShell>
                      </label>
                      <Stepper label="Seats" value={seats} min={1} max={Math.max(1, Math.min(freeSeats, room.capacity || freeSeats))} onChange={setSeats} hint={err("seats") ?? `${freeSeats} seat(s) available`} danger={Boolean(err("seats"))} />
                      <Stepper label={unit === "month" ? "Stay length (months)" : "Stay length (nights)"} value={length} min={1} max={unit === "month" ? 24 : 60} onChange={(v) => { setLength(v); setPayNow((p) => Math.min(p, v)); }} hint={`Move-out · ${moveOut.toLocaleDateString("en-GB", { weekday: "short" })} ${moveOut.getDate()} ${moveOut.toLocaleDateString("en-GB", { month: "short" })}`} />
                    </div>
                  </>
                )}
              </Section>

              {/* 5 · Billing */}
              <Section num={5} title="Billing">
                {unit === "month" ? (
                  <>
                    <SegmentedField label={`Arrival month (${monthName}) charge`} value={billing} onChange={(v) => setBilling(v as typeof billing)} options={[["full", `Full month — ${fmtMoney(monthly)}`], ["prorate", `Prorated — ${fmtMoney(proratedCharge)}`]]} />
                    {billing === "prorate" ? (
                      // The worked-out amount is only a suggestion: type any amount to charge more or less.
                      <div className="flex flex-col gap-1.5">
                        <TextField label={`Prorated charge for ${monthName}`} value={firstInput} onChange={(v) => setFirstInput(v.replace(/[^\d.]/g, ""))} placeholder={String(prorated)} inputMode="decimal" error={err("firstMonth")} />
                        <p className="text-label text-ink-3">
                          {daysLeft} day{daysLeft === 1 ? "" : "s"} left in {monthName} → worked out {fmtMoney(prorated)}. Leave empty to use it, or type your own amount.
                          {customFirst != null && Number.isFinite(customFirst) && customFirst !== prorated ? (
                            <span className={customFirst > prorated ? "text-warning" : "text-brand-text"}> {fmtMoney(Math.abs(customFirst - prorated))} {customFirst > prorated ? "more" : "less"} than worked out.</span>
                          ) : null}
                        </p>
                      </div>
                    ) : null}
                    <div className="flex flex-col gap-1.5">
                      <Stepper label="Paying now (months of rent)" value={payNow} min={1} max={length} onChange={setPayNow} />
                      <p className="text-label text-ink-3">Counted from the move-in month. Set move-in to the real check-in date if they already live here.</p>
                    </div>
                    {toggle(negRent, setNegRent, "Use negotiated monthly rent")}
                    {negRent ? <TextField label="Agreed rent / month" value={rentInput} onChange={(v) => setRentInput(v.replace(/[^\d.]/g, ""))} placeholder={String(listRent)} inputMode="decimal" error={err("rent")} /> : null}
                    {toggle(negSec, setNegSec, "Use negotiated security deposit")}
                    {negSec ? <TextField label="Security deposit" value={secInput} onChange={(v) => setSecInput(v.replace(/[^\d.]/g, ""))} placeholder={String(listSecurity)} inputMode="decimal" /> : null}
                    {toggle(retOn, setRetOn, "Set returnable security (amount to give back later)")}
                    {retOn ? <TextField label="Returnable security" value={retInput} onChange={(v) => setRetInput(v.replace(/[^\d.]/g, ""))} placeholder={String(security)} inputMode="decimal" /> : null}
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextField
                        label={`Rate / night per seat (${cur.toUpperCase()})`}
                        value={nightInput}
                        onChange={(v) => {
                          setNightInput(v.replace(/[^\d.]/g, ""));
                          setNightTotalInput("");
                        }}
                        placeholder={String(listNightly)}
                        inputMode="decimal"
                        error={err("nightly")}
                      />
                      <TextField
                        label={`Total for stay (${cur.toUpperCase()})`}
                        value={nightTotalInput}
                        onChange={(v) => setNightTotalInput(v.replace(/[^\d.]/g, ""))}
                        placeholder={String(nightCalc)}
                        inputMode="decimal"
                        error={err("nightTotal")}
                      />
                    </div>
                    <p className="text-label text-ink-2">
                      {nightTotalCustom ? (
                        <>
                          Custom total · worked out would be {fmtMoney(nightCalc)}.{" "}
                          <button type="button" className="cursor-pointer font-medium text-brand-text hover:underline" onClick={() => setNightTotalInput("")}>
                            Use worked-out total
                          </button>
                        </>
                      ) : (
                        <>
                          {fmtMoney(nightly)} × {seats} seat{seats === 1 ? "" : "s"} × {length} night{length === 1 ? "" : "s"} = <span className="font-semibold text-ink">{fmtMoney(nightCalc)}</span> · no security deposit
                        </>
                      )}
                    </p>
                  </div>
                )}
                <div className="flex flex-col gap-1.5">
                  <FieldLabel>Payment method</FieldLabel>
                  <div role="radiogroup" aria-label="Payment method" className="flex flex-wrap gap-2">
                    {METHODS.map((m) => (
                      <button key={m.key} type="button" role="radio" aria-checked={method === m.key} onClick={() => setMethod(m.key)} className={cn("flex h-10 cursor-pointer items-center gap-2 rounded-[12px] border px-3.5 text-body font-medium [&_svg]:size-[18px]", method === m.key ? "border-brand-border bg-brand-tint text-ink" : "glass-2 text-ink-2 hover:text-ink")}>
                        {m.icon}{m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <FieldLabel>Collected now?</FieldLabel>
                  <CollectedRow
                    title="Rent"
                    amount={room ? fmtMoney(rentDueNow) : "—"}
                    hint={unit === "month" ? `${payNow} month${payNow === 1 ? "" : "s"} due now` : `${length} ${length === 1 ? "night" : "nights"}`}
                    paid={rentPaid}
                    onChange={(v) => { setRentPaid(v); if (!v) setReceived(""); }}
                  >
                    <TextField label={`Rent received (${cur.toUpperCase()})`} value={received} onChange={(v) => setReceived(v.replace(/[^\d.]/g, ""))} placeholder={String(rentDueNow)} inputMode="decimal" error={err("received")} />
                  </CollectedRow>
                  {unit === "month" && security > 0 ? (
                    <CollectedRow title="Security deposit" amount={fmtMoney(security)} hint={`returnable ${fmtMoney(returnable)}`} paid={secPaid} onChange={setSecPaid} />
                  ) : null}
                </div>
              </Section>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-glass-divider px-6 py-4">
            <p className="min-w-0 flex-1 text-label text-ink-2">
              {showErrors && errorCount ? `${errorCount} field${errorCount === 1 ? "" : "s"} need attention` : errorCount ? `Required: full name, phone${type !== "other" ? `, ${type === "employee" ? "company" : "institution"} name` : ""}, move-in` : "All required fields complete"}
            </p>
            <Dialog.Close asChild><GlassButton variant="ghost">Cancel</GlassButton></Dialog.Close>
            <GlassButton variant="glass" disabled={create.isPending} onClick={() => submit(true)}><CalendarDays /> Save as reservation</GlassButton>
            <GlassButton disabled={create.isPending} className={cn(errorCount && "opacity-50")} onClick={() => submit(false)}>
              {create.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus />} Add member
            </GlassButton>
          </div>
          </>)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function LabeledText({ label, required, tag, value, onChange, placeholder, error }: { label: string; required?: boolean; tag?: React.ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; error?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center"><FieldLabel required={required}>{label}</FieldLabel>{tag}</span>
      <InputShell invalid={Boolean(error)}>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={error ? true : undefined} className="w-full bg-transparent text-body text-ink outline-none placeholder:text-ink-3" />
      </InputShell>
      {error ? <span className="text-label font-medium text-danger">{error}</span> : null}
    </label>
  );
}

function Stepper({ label, value, min, max, onChange, hint, danger }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; hint?: string; danger?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>{label}</FieldLabel>
      <div className="glass-2 flex h-11 w-fit items-center gap-1 rounded-[14px] px-1">
        <StepBtn label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus /></StepBtn>
        <span className="w-10 text-center text-body font-semibold text-ink">{value}</span>
        <StepBtn label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus /></StepBtn>
      </div>
      {hint ? <span className={cn("text-label", danger ? "text-danger" : "text-ink-3")}>{hint}</span> : null}
    </div>
  );
}
