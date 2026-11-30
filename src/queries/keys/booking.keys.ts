import type { BookingsListParams } from "@/types/domain/booking.types";

export const bookingKeys = {
  all: ["bookings"] as const,
  lists: () => [...bookingKeys.all, "list"] as const,
  list: (params: BookingsListParams) => [...bookingKeys.lists(), params] as const,
  details: () => [...bookingKeys.all, "detail"] as const,
  detail: (id: string) => [...bookingKeys.details(), id] as const,
  idDocuments: (id: string) => [...bookingKeys.details(), id, "id-documents"] as const,
  dailyStats: (days: number) => [...bookingKeys.all, "daily-stats", days] as const,
  overview: (days: number, weeks: number, months: number, hostel?: string) =>
    [...bookingKeys.all, "overview", days, weeks, months, hostel ?? "all"] as const,
  revenue: () => [...bookingKeys.all, "revenue"] as const,
  summary: (hostel?: string) => [...bookingKeys.all, "summary", hostel ?? "all"] as const,
};
