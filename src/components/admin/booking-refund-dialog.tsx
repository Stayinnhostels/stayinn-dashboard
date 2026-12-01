import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Ban, Check, Loader2, LogOut, Shield, Wallet, X } from "lucide-react";
import { GlassButton } from "@/components/glass";
import { cn } from "@/lib/utils";
import { formatMoney, normalizeMoneyCurrency } from "@/lib/payments";
import {
  buildBookingRentTimeline,
  rentCollectedFromTimeline,
} from "@/lib/rent-ledger";
import {
  bookingSecurityAmount,
  isMonthlyBooking,
} from "@/lib/security-deposit";
import { SECURITY_STATUS_LABELS } from "@/types/domain/resident.types";
import type { Booking } from "@/types/domain/booking.types";

export type CheckoutConfirmExtras = {
  securityReturned: number;
  /** Rent collected for the days stayed in the checkout month (0 = nothing collected). */
  rentCollected?: number;
};

type BookingRefundDialogProps = {
  open: boolean;
  booking: Booking | null;
  mode: "cancel" | "checkout";
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (amountRefunded: number, checkoutExtras?: CheckoutConfirmExtras) => void;
};

const PAID_STATUSES = new Set(["confirmed", "checked_in", "checked_out"]);

export function BookingRefundDialog({
  open,
  booking,
  mode,
  submitting,
  onClose,
  onConfirm,
}: BookingRefundDialogProps) {
  const cur = normalizeMoneyCurrency(booking?.currency);
  const contractTotal = booking?.total_amount ?? 0;
  const rentCollected = useMemo(() => {
    if (!booking) return 0;
    if (booking.amount_paid_upfront != null) return booking.amount_paid_upfront;
    return rentCollectedFromTimeline(buildBookingRentTimeline(booking));
  }, [booking]);
  /** Checkout refunds are based on rent actually collected, not the full contract. */
  const rentBasis =
    mode === "checkout" ? (rentCollected > 0 ? rentCollected : contractTotal) : contractTotal;
  const requiresRefund = booking ? PAID_STATUSES.has(booking.status) : false;

  const [refundText, setRefundText] = useState("0");
  const [monthRentText, setMonthRentText] = useState("0");

  // Checkout month = today's month; only ask when that month's rent is not already fully paid.
  const checkoutMonthEntry = useMemo(() => {
    if (!booking || mode !== "checkout") return null;
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const entry = buildBookingRentTimeline({
      ...booking,
      check_out: `${key}-${String(now.getDate()).padStart(2, "0")}`,
    }).find((m) => m.month === key);
    return entry && entry.payment_status !== "paid" ? entry : null;
  }, [booking, mode]);
  const showMonthRent = checkoutMonthEntry != null;
  const monthRentNum = Number(monthRentText);
  const monthRentValid =
    !showMonthRent ||
    (monthRentText.trim() !== "" && Number.isFinite(monthRentNum) && monthRentNum >= 0);
  const [securityReturnText, setSecurityReturnText] = useState("0");

  const securityAmount = booking ? bookingSecurityAmount(booking, cur) : null;
  const securityRemainingHeld =
    booking?.security_remaining != null
      ? booking.security_remaining
      : securityAmount != null
        ? Math.max(
            0,
            securityAmount -
              (booking?.security_returned ?? 0) -
              (booking?.security_retained ?? 0),
          )
        : 0;
  const securityPaid =
    booking?.security_status === "paid" ||
    (booking?.security_status === "held" && securityRemainingHeld > 0);
  const showSecurityCheckout =
    mode === "checkout" &&
    booking != null &&
    isMonthlyBooking(booking) &&
    securityAmount != null &&
    securityRemainingHeld > 0;

  useEffect(() => {
    if (!open || !booking) return;
    if (!requiresRefund) {
      setRefundText("0");
    } else {
      setRefundText(mode === "cancel" ? String(rentBasis) : "0");
    }
    setMonthRentText("0");
    if (showSecurityCheckout && securityPaid) {
      setSecurityReturnText(String(securityRemainingHeld));
    } else {
      setSecurityReturnText("0");
    }
  }, [
    open,
    booking?.id,
    rentBasis,
    requiresRefund,
    mode,
    showSecurityCheckout,
    securityPaid,
    securityRemainingHeld,
  ]);

  const refundNum = Number(refundText);
  const securityReturnNum = Number(securityReturnText);
  const retained = useMemo(() => {
    if (!Number.isFinite(refundNum)) return 0;
    return Math.max(0, Math.round((rentBasis - refundNum) * 100) / 100);
  }, [refundNum, rentBasis]);
  const securityKept = useMemo(() => {
    if (!showSecurityCheckout || !securityPaid) return 0;
    if (!Number.isFinite(securityReturnNum)) return securityRemainingHeld;
    return Math.max(0, Math.round((securityRemainingHeld - securityReturnNum) * 100) / 100);
  }, [showSecurityCheckout, securityPaid, securityRemainingHeld, securityReturnNum]);

  const rentValid =
    Number.isFinite(refundNum) &&
    refundNum >= 0 &&
    refundNum <= rentBasis &&
    (!requiresRefund || refundText.trim() !== "");
  const securityValid =
    !showSecurityCheckout ||
    !securityPaid ||
    (Number.isFinite(securityReturnNum) &&
      securityReturnNum >= 0 &&
      securityReturnNum <= securityRemainingHeld &&
      securityReturnText.trim() !== "");
  const valid = rentValid && securityValid && monthRentValid;

  const isCancel = mode === "cancel";
  const sym = cur === "usd" ? "$" : "Rs";
  const roomLine = booking
    ? [
        booking.room_number != null ? `Room ${booking.room_number}` : null,
        booking.seat_label ? `Seat ${booking.seat_label}` : null,
        booking.booking_code ?? null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const rentRefundShown = Number.isFinite(refundNum) ? Math.max(0, Math.min(refundNum, rentBasis)) : 0;
  const secReturnShown = Number.isFinite(securityReturnNum) ? Math.max(0, Math.min(securityReturnNum, securityRemainingHeld)) : 0;
  const rentTooMuch = Number.isFinite(refundNum) && refundNum > rentBasis;
  const secTooMuch = Number.isFinite(securityReturnNum) && securityReturnNum > securityRemainingHeld;
  const keepToReturn = (v: string, total: number) => {
    const k = Number(v.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(k)) return String(total);
    return String(Math.max(0, Math.round((total - Math.min(k, total)) * 100) / 100));
  };

  function submit() {
    const rentRefunded = requiresRefund ? refundNum : 0;
    if (mode === "checkout") {
      onConfirm(rentRefunded, {
        securityReturned: showSecurityCheckout && securityPaid ? securityReturnNum : 0,
        ...(showMonthRent ? { rentCollected: monthRentNum } : {}),
      });
    } else {
      onConfirm(rentRefunded);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="glass-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[92svh] flex-col overflow-hidden rounded-t-[28px] font-geist text-ink outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[calc(100svh-48px)] md:w-[500px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[24px] md:data-[state=open]:fade-in-0 md:data-[state=open]:zoom-in-95 md:data-[state=open]:slide-in-from-bottom-0"
        >
          {/* Header */}
          <div className="flex items-start gap-3 border-b border-glass-divider px-5 pt-5 pb-4">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-[12px] [&_svg]:size-[18px]", isCancel ? "bg-danger-tint text-danger" : "bg-brand-tint text-brand-text")}>
              {isCancel ? <Ban aria-hidden /> : <LogOut aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-hero text-ink">
                {isCancel ? "Cancel booking" : "Check out"}
              </Dialog.Title>
              <p className="truncate text-label text-ink-2">
                {booking ? <span className="font-medium text-ink">{booking.guest_name}</span> : null}
                {roomLine ? ` · ${roomLine}` : ""}
              </p>
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label="Close" className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-2 hover:bg-glass-inset hover:text-ink">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          {booking ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4 [&>*]:shrink-0">
              {/* Summary */}
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-glass-divider bg-glass-divider">
                <Stat label={mode === "checkout" && rentCollected > 0 ? "Rent collected" : "Booking total"} value={formatMoney(mode === "checkout" && rentCollected > 0 ? rentCollected : contractTotal, cur)} />
                <Stat
                  label={showSecurityCheckout ? "Security held" : "Contract total"}
                  value={showSecurityCheckout ? formatMoney(securityRemainingHeld, cur) : formatMoney(contractTotal, cur)}
                />
              </div>

              {/* Rent refund */}
              {requiresRefund ? (
                <Section icon={<Wallet />} title={isCancel ? "Refund" : "Rent refund"} aside={`Max ${formatMoney(rentBasis, cur)}`}>
                  <Quick
                    options={[
                      ["Refund none", 0],
                      ["Refund all", rentBasis],
                    ]}
                    value={refundNum}
                    onPick={(v) => setRefundText(String(v))}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <MoneyField id="amount-refunded" label="Returned to guest" tone="text-danger" sym={sym} value={refundText} invalid={rentTooMuch} onChange={setRefundText} />
                    <MoneyField label="Kept (revenue)" tone="text-success" sym={sym} value={rentTooMuch ? "0" : String(retained)} onChange={(v) => setRefundText(keepToReturn(v, rentBasis))} />
                  </div>
                  <SplitBar left={rentRefundShown} total={rentBasis} />
                  {rentTooMuch ? <Hint danger>Can&apos;t refund more than {formatMoney(rentBasis, cur)}.</Hint> : null}
                </Section>
              ) : (
                <p className="rounded-[16px] border border-glass-divider bg-glass-inset px-3.5 py-3 text-label text-ink-2">
                  {isCancel ? "No payment was collected — nothing to refund." : "No rent refund for this stay."}
                </p>
              )}

              {/* Checkout-month rent */}
              {showMonthRent && checkoutMonthEntry ? (
                <Section icon={<Wallet />} title={`${checkoutMonthEntry.label} rent`} aside="Days stayed">
                  <MoneyField id="month-rent-collected" label="Collected for this month" sym={sym} value={monthRentText} invalid={!monthRentValid} onChange={setMonthRentText} />
                  <Hint>Enter 0 if nothing was collected — the guest is then removed from {checkoutMonthEntry.label} rent.</Hint>
                </Section>
              ) : null}

              {/* Security */}
              {showSecurityCheckout && securityAmount != null ? (
                <Section
                  icon={<Shield />}
                  title="Security deposit"
                  aside={
                    <>
                      Held <span className="font-semibold text-ink">{formatMoney(securityRemainingHeld, cur)}</span>
                      {securityAmount !== securityRemainingHeld ? <span className="text-ink-3"> of {formatMoney(securityAmount, cur)}</span> : null}
                    </>
                  }
                >
                  {securityPaid ? (
                    <>
                      <Quick
                        options={[
                          ["Return all", securityRemainingHeld],
                          ["Keep all", 0],
                        ]}
                        value={securityReturnNum}
                        onPick={(v) => setSecurityReturnText(String(v))}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <MoneyField id="security-returned" label="Returning to guest" tone="text-danger" sym={sym} value={securityReturnText} invalid={secTooMuch} onChange={setSecurityReturnText} />
                        <MoneyField
                          label="Keeping (revenue)"
                          tone="text-success"
                          sym={sym}
                          value={secTooMuch ? "0" : String(securityKept)}
                          onChange={(v) => setSecurityReturnText(keepToReturn(v, securityRemainingHeld))}
                        />
                      </div>
                      <SplitBar left={secReturnShown} total={securityRemainingHeld} />
                      <Hint danger={secTooMuch}>
                        {secTooMuch
                          ? `Can't return more than ${formatMoney(securityRemainingHeld, cur)}.`
                          : securityKept > 0
                            ? `${formatMoney(securityKept, cur)} kept counts as revenue for the checkout month.`
                            : "Full deposit goes back to the guest."}
                      </Hint>
                    </>
                  ) : (
                    <Hint>
                      Status: {SECURITY_STATUS_LABELS[booking.security_status ?? "not_paid"] ?? booking.security_status}. No deposit is marked as collected — update it on the booking page if you took one.
                    </Hint>
                  )}
                </Section>
              ) : null}
            </div>
          ) : null}

          {/* Footer */}
          <div className="flex flex-col-reverse gap-2 border-t border-glass-divider px-5 py-4 sm:flex-row sm:justify-end">
            <GlassButton variant="glass" onClick={onClose} disabled={submitting}>
              {isCancel ? "Keep booking" : "Go back"}
            </GlassButton>
            <GlassButton variant={isCancel ? "danger" : "primary"} disabled={!valid || submitting} onClick={submit}>
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
              {submitting ? (isCancel ? "Cancelling…" : "Saving…") : isCancel ? "Cancel booking" : "Confirm check-out"}
            </GlassButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 bg-glass-inset px-3.5 py-3">
      <span className="text-label text-ink-2">{label}</span>
      <span className="text-[18px] leading-6 font-semibold tracking-[-0.2px] text-ink tabular-nums">{value}</span>
    </div>
  );
}

function Section({ icon, title, aside, children }: { icon: ReactNode; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[16px] border border-glass-divider bg-glass-inset px-3.5 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-eyebrow text-ink-2 uppercase [&_svg]:size-3.5">
          {icon}
          {title}
        </p>
        {aside ? <span className="text-label text-ink-2">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Quick({ options, value, onPick }: { options: [string, number][]; value: number; onPick: (v: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([label, v]) => (
        <button
          key={label}
          type="button"
          onClick={() => onPick(v)}
          className={cn(
            "cursor-pointer rounded-full border px-3 py-1 text-label font-medium transition-colors",
            value === v ? "border-brand-border bg-brand-tint text-brand-text" : "border-glass-divider text-ink-2 hover:text-ink",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function MoneyField({
  id,
  label,
  tone,
  sym,
  value,
  invalid,
  onChange,
}: {
  id?: string;
  label: string;
  tone?: string;
  sym: string;
  value: string;
  invalid?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5" htmlFor={id}>
      <span className={cn("text-label font-medium", tone ?? "text-ink-2")}>{label}</span>
      <span className={cn("glass-2 flex h-11 items-center rounded-[14px] px-3.5 focus-within:ring-2 focus-within:ring-brand-border", invalid && "border-danger!")}>
        <span className="text-body text-ink-2">{sym}&nbsp;</span>
        <input
          id={id}
          value={value}
          inputMode="decimal"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
          className="w-full min-w-0 bg-transparent text-body text-ink tabular-nums outline-none"
          aria-invalid={invalid || undefined}
        />
      </span>
    </label>
  );
}

/** Visual split: returned (left, danger) vs kept (right, success). */
function SplitBar({ left, total }: { left: number; total: number }) {
  const pct = total > 0 ? Math.min(100, (left / total) * 100) : 0;
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-success/70" aria-hidden>
      <div className="h-full bg-danger/80 transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

function Hint({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return <p className={cn("text-label", danger ? "text-danger" : "text-ink-2")}>{children}</p>;
}
