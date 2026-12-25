import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, Loader2, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { downloadResidentMonthInvoiceApi } from "@/api/residents";
import { useResidentDetailQuery } from "@/queries/residents";
import { RentStatusPill } from "@/components/admin/residents/rent-status";
import { formatMoney } from "@/lib/payments";
import { useAuthStore } from "@/stores/auth/auth.store";

/** First month of the stay (matches the backend: move-in month if on the timeline, else the earliest month). */
function firstStayMonth(months: string[], moveIn: string | null | undefined) {
  const sorted = [...months].sort();
  const mi = moveIn ? moveIn.slice(0, 7) : null;
  if (mi && (sorted.length === 0 || sorted.includes(mi))) return mi;
  return sorted[0] ?? null;
}

/** One-click monthly payment slip download for a booking. */
export function SlipDownloadDialog({
  bookingId,
  guestName,
  open,
  onOpenChange,
}: {
  bookingId: string | null;
  guestName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const token = useAuthStore((s) => s.token);
  const { data, isLoading, isError } = useResidentDetailQuery(open ? bookingId : null);
  const [busy, setBusy] = useState<string | null>(null);
  const timeline = data?.rent_timeline ?? [];
  const currency = data?.rent_summary?.currency ?? data?.resident?.currency ?? "pkr";
  const security = Number(data?.resident?.security_amount ?? 0);
  const first = firstStayMonth(timeline.map((m) => m.month), data?.stay?.move_in);

  async function download(month: string, label: string) {
    if (!token || !bookingId) return;
    setBusy(month);
    try {
      await downloadResidentMonthInvoiceApi(token, bookingId, month);
      toast.success(`Slip for ${label} downloaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Slip download failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          onClick={(e) => e.stopPropagation()}
          className="glass-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[90svh] flex-col overflow-hidden rounded-t-[28px] font-geist text-ink outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[min(520px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px]"
        >
          <div className="flex items-start gap-3 border-b border-glass-divider px-6 py-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Dialog.Title className="text-card-title text-ink">Payment slips</Dialog.Title>
              <p className="truncate text-label text-ink-2">
                {guestName ? `${guestName} · ` : ""}one slip per month
              </p>
            </div>
            <Dialog.Close aria-label="Close" className="glass-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] text-ink">
              <X className="size-[18px]" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-body text-ink-2">
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> Loading months…
              </div>
            ) : isError || timeline.length === 0 ? (
              <p className="py-10 text-center text-body text-ink-2">No monthly slips for this booking yet.</p>
            ) : (
              <ul className="flex flex-col">
                {timeline.map((m) => {
                  const withSecurity = m.month === first && security > 0;
                  return (
                    <li key={m.month} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 hover:bg-glass-inset">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-body font-medium text-ink">{m.label}</span>
                        <span className="text-label text-ink-2">
                          Rent {formatMoney(m.rent_amount, currency)}
                          {withSecurity ? ` + security ${formatMoney(security, currency)}` : ""}
                        </span>
                        {withSecurity ? (
                          <span className="inline-flex items-center gap-1 text-label text-brand-text">
                            <ShieldCheck className="size-3.5" aria-hidden /> Security: 50% non-refundable (maintenance), 50% refundable at check-out
                          </span>
                        ) : null}
                      </div>
                      <RentStatusPill status={m.payment_status} />
                      <button
                        type="button"
                        aria-label={`Download slip for ${m.label}`}
                        disabled={busy != null}
                        onClick={() => void download(m.month, m.label)}
                        className="glass-2 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-ink hover:bg-glass-inset disabled:cursor-default disabled:opacity-50"
                      >
                        {busy === m.month ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
