import { useState } from "react";
import { CheckCircle2, Download, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { GlassButton, Tag } from "@/components/glass";
import { downloadBookingInvoiceApi } from "@/api/bookings/bookingDetailActions.api";
import { downloadDepositReceiptApi } from "@/api/security/securityDeposits.api";
import { useAuthStore } from "@/stores/auth/auth.store";
import { cn } from "@/lib/utils";

/**
 * Booking modal · "Rent / Security collected?" — Paid or Unpaid for each, and once the
 * booking is saved, download the rent receipt (invoice PDF) and the deposit receipt.
 */

export function PaidToggle({ label, paid, onChange }: { label: string; paid: boolean; onChange: (paid: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1 rounded-[12px] border border-glass-divider bg-glass-inset p-[3px]">
      {([false, true] as const).map((v) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={paid === v}
          onClick={() => onChange(v)}
          className={cn(
            "flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 text-label font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-border",
            paid === v ? (v ? "bg-success text-white shadow-sm" : "bg-glass-3 text-ink shadow-sm") : "text-ink-3 hover:text-ink",
          )}
        >
          {v ? <CheckCircle2 className="size-3.5" aria-hidden /> : null}
          {v ? "Paid" : "Unpaid"}
        </button>
      ))}
    </div>
  );
}

/** One "collected?" line: what it is, how much, and the Paid / Unpaid switch. */
export function CollectedRow({
  title,
  amount,
  hint,
  paid,
  onChange,
  children,
}: {
  title: string;
  amount: string;
  hint?: string;
  paid: boolean;
  onChange: (paid: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-[16px] border px-4 py-3", paid ? "border-success/40 bg-success-tint" : "border-glass-divider bg-glass-inset")}>
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2 text-body font-semibold text-ink">
            {title}
            <Tag tone={paid ? "success" : "danger"} showDot>{paid ? "Collected" : "Not collected"}</Tag>
          </span>
          <span className="text-label text-ink-2">{amount}{hint ? ` · ${hint}` : ""}</span>
        </div>
        <PaidToggle label={`${title} collected`} paid={paid} onChange={onChange} />
      </div>
      {paid && children ? children : null}
    </div>
  );
}

export type SavedPayment = { bookingId: string; guestName: string; rent: number; security: number; heading: string };

/** Shown in the modal after saving when rent and/or security were marked paid. */
export function ReceiptsReady({ saved, money, onDone, doneLabel = "Done" }: { saved: SavedPayment; money: (n: number) => string; onDone: () => void; doneLabel?: string }) {
  const token = useAuthStore((s) => s.token);
  const [busy, setBusy] = useState<"rent" | "security" | null>(null);

  async function download(kind: "rent" | "security") {
    if (!token) return;
    setBusy(kind);
    try {
      if (kind === "rent") await downloadBookingInvoiceApi(token, saved.bookingId);
      else await downloadDepositReceiptApi(token, saved.bookingId);
      toast.success(kind === "rent" ? "Rent receipt downloaded" : "Security receipt downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not download the receipt");
    } finally {
      setBusy(null);
    }
  }

  const card = "glass-2 flex items-center gap-3 rounded-[16px] px-4 py-3";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-success-tint text-success [&_svg]:size-7"><CheckCircle2 aria-hidden /></span>
      <div className="flex flex-col gap-1">
        <p className="text-hero text-ink">{saved.heading}</p>
        <p className="text-body text-ink-2">Payment saved for {saved.guestName}. Download the receipt{saved.rent > 0 && saved.security > 0 ? "s" : ""} below.</p>
      </div>
      <div className="flex w-full max-w-[460px] flex-col gap-2.5 text-left">
        {saved.rent > 0 ? (
          <div className={card}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-tint text-brand-text [&_svg]:size-4"><Download aria-hidden /></span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold text-ink">Rent receipt</span>
              <span className="text-label text-ink-2">Rent paid · {money(saved.rent)}</span>
            </div>
            <GlassButton size="sm" disabled={busy !== null} onClick={() => void download("rent")}>
              {busy === "rent" ? <Loader2 className="animate-spin" /> : <Download />} Download
            </GlassButton>
          </div>
        ) : null}
        {saved.security > 0 ? (
          <div className={card}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-tint text-brand-text [&_svg]:size-4"><ShieldCheck aria-hidden /></span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold text-ink">Security receipt</span>
              <span className="text-label text-ink-2">Deposit paid · {money(saved.security)}</span>
            </div>
            <GlassButton size="sm" disabled={busy !== null} onClick={() => void download("security")}>
              {busy === "security" ? <Loader2 className="animate-spin" /> : <Download />} Download
            </GlassButton>
          </div>
        ) : null}
      </div>
      <GlassButton variant="glass" onClick={onDone}>{doneLabel}</GlassButton>
    </div>
  );
}
