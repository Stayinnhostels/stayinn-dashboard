import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, ArrowRightLeft, BedDouble, Check, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { GlassButton, Tag } from "@/components/glass";
import { cn } from "@/lib/utils";
import { useTransferBookingRoomMutation } from "@/queries/bookings";
import { useRoomsQuery } from "@/queries/rooms";
import type { BookingStatus } from "@/types/domain/booking.types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  currentRoomId: string | null;
  currentRoomTitle?: string | null;
  seatsBooked: number;
  hostelId?: string | null;
  bookingStatus: BookingStatus | string;
};

export function ChangeRoomDialog({
  open,
  onOpenChange,
  bookingId,
  currentRoomId,
  currentRoomTitle,
  seatsBooked,
  hostelId,
  bookingStatus,
}: Props) {
  const transfer = useTransferBookingRoomMutation();
  const bedsNeeded = Math.max(1, Number(seatsBooked) || 1);

  const { data: roomsData, isLoading: roomsLoading } = useRoomsQuery(
    {
      limit: 200,
      ...(hostelId ? { hostel: hostelId } : {}),
    },
    { enabled: open },
  );

  const [roomId, setRoomId] = useState("");
  const [query, setQuery] = useState("");

  const blocked = bookingStatus === "cancelled" || bookingStatus === "checked_out";

  const eligibleRooms = useMemo(() => {
    const rooms = roomsData?.rooms ?? [];
    return rooms
      .filter((room) => {
        if (currentRoomId && room.id === currentRoomId) return false;
        if (room.status === "maintenance" || room.status === "draft") return false;
        return room.beds_available >= bedsNeeded;
      })
      .sort((a, b) => {
        const an = a.room_number ?? Number.POSITIVE_INFINITY;
        const bn = b.room_number ?? Number.POSITIVE_INFINITY;
        if (an !== bn) return an - bn;
        return a.title.localeCompare(b.title);
      });
  }, [roomsData?.rooms, currentRoomId, bedsNeeded]);

  const visibleRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return eligibleRooms;
    return eligibleRooms.filter(
      (room) => String(room.room_number ?? "").includes(q) || room.title.toLowerCase().includes(q),
    );
  }, [eligibleRooms, query]);

  useEffect(() => {
    if (!open) return;
    setRoomId("");
    setQuery("");
  }, [open, bookingId]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (blocked) {
      toast.error("This booking is finished — room can't be changed");
      return;
    }
    if (!roomId) {
      toast.error("Pick a room first");
      return;
    }

    transfer.mutate(
      {
        id: bookingId,
        previousRoomId: currentRoomId,
        input: { room_id: roomId },
      },
      {
        onSuccess: (booking) => {
          toast.success(`Moved to ${booking.room_title ?? "new room"}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "Could not change room"),
      },
    );
  }

  const canSave = !blocked && !!roomId && !transfer.isPending && eligibleRooms.length > 0;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="glass-3 fixed inset-x-0 bottom-0 z-50 flex max-h-[90svh] flex-col overflow-hidden rounded-t-[28px] font-geist text-ink outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[min(640px,calc(100svh-48px))] sm:w-[min(480px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px]"
        >
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            {/* Header */}
            <div className="flex items-start gap-3 px-6 pt-6 pb-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-tint text-brand-text">
                <ArrowRightLeft className="size-[18px]" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-hero text-ink">Change room</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-label text-ink-2">
                  {bedsNeeded === 1 ? "Rooms with at least 1 free bed" : `Rooms with at least ${bedsNeeded} free beds`}
                </Dialog.Description>
              </div>
              <Dialog.Close
                aria-label="Close"
                className="glass-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] text-ink outline-none hover:bg-glass-inset focus-visible:ring-2 focus-visible:ring-brand-border"
              >
                <X className="size-[18px]" aria-hidden />
              </Dialog.Close>
            </div>

            {/* Current room */}
            <div className="px-6">
              <div className="glass-inset flex min-w-0 items-center gap-3 rounded-[16px] px-4 py-3">
                <BedDouble className="size-[18px] shrink-0 text-ink-2" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-eyebrow text-ink-3">Now in</p>
                  <p className="truncate text-body font-semibold text-ink" title={currentRoomTitle ?? undefined}>
                    {currentRoomTitle || "—"}
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="flex min-h-0 flex-1 flex-col px-6 pt-5 pb-2">
              {blocked ? (
                <Notice tone="danger" title="Room can't be changed">
                  This guest has already checked out or the booking was cancelled.
                </Notice>
              ) : roomsLoading ? (
                <p className="flex items-center gap-2 py-6 text-body text-ink-2">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Loading rooms…
                </p>
              ) : eligibleRooms.length === 0 ? (
                <Notice tone="warning" title="No other room is free enough.">
                  {bedsNeeded === 1
                    ? "Every other room is full right now. Free a bed somewhere, then try again."
                    : `This guest uses ${bedsNeeded} beds, and no other room has that many free. Free some beds, then try again.`}
                </Notice>
              ) : (
                <>
                  <div className="mb-2 flex shrink-0 items-center justify-between gap-3">
                    <p className="text-label font-medium text-ink-2">Move to</p>
                    <p className="text-label text-ink-3">
                      {eligibleRooms.length} room{eligibleRooms.length === 1 ? "" : "s"} available
                    </p>
                  </div>
                  {eligibleRooms.length > 5 ? (
                    <label className="glass-inset mb-2 flex h-10 shrink-0 items-center gap-2 rounded-[12px] px-3 focus-within:ring-2 focus-within:ring-brand-border">
                      <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search room number or name"
                        className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
                      />
                    </label>
                  ) : null}
                  <div
                    role="radiogroup"
                    aria-label="Move to"
                    className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 py-1"
                  >
                    {visibleRooms.length === 0 ? (
                      <p className="py-4 text-center text-body text-ink-2">No room matches “{query}”.</p>
                    ) : (
                      visibleRooms.map((room) => {
                        const selected = room.id === roomId;
                        return (
                          <button
                            key={room.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setRoomId(room.id)}
                            className={cn(
                              "flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-[16px] border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-border",
                              selected
                                ? "border-brand-border bg-brand-tint"
                                : "border-glass-divider bg-glass-2 hover:bg-glass-inset",
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-10 min-w-12 shrink-0 items-center justify-center rounded-[12px] px-2 text-card-title tabular-nums",
                                selected ? "bg-brand text-white" : "bg-glass-inset text-ink",
                              )}
                            >
                              {room.room_number ?? "—"}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body font-medium text-ink" title={room.title}>
                                {room.title || `Room ${room.room_number ?? ""}`}
                              </span>
                              <span className="mt-0.5 block text-label text-ink-2">
                                {room.beds_available} of {room.beds_total} beds free
                                {room.floor != null ? ` · ${room.floor === 0 ? "Ground floor" : `Floor ${room.floor}`}` : ""}
                              </span>
                            </span>
                            {selected ? (
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                                <Check className="size-3.5" aria-hidden />
                              </span>
                            ) : (
                              <Tag tone="success" className="hidden sm:inline-flex">
                                {room.beds_available === 1 ? "1 bed free" : `${room.beds_available} free`}
                              </Tag>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-glass-divider px-6 py-4">
              <Dialog.Close asChild>
                <GlassButton type="button" variant="ghost">Cancel</GlassButton>
              </Dialog.Close>
              <GlassButton type="submit" disabled={!canSave}>
                {transfer.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRightLeft aria-hidden />}
                {transfer.isPending ? "Saving…" : "Move guest"}
              </GlassButton>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Notice({ tone, title, children }: { tone: "warning" | "danger"; title: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-[16px] border px-4 py-3",
        tone === "warning" ? "border-warning bg-warning-tint" : "border-danger bg-danger-tint",
      )}
    >
      <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", tone === "warning" ? "text-warning" : "text-danger")} aria-hidden />
      <div className="min-w-0">
        <p className={cn("text-body font-semibold", tone === "warning" ? "text-warning" : "text-danger")}>{title}</p>
        <p className="mt-0.5 text-label text-ink-2">{children}</p>
      </div>
    </div>
  );
}
