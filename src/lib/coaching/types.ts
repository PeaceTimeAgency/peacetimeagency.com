
export const COACHING_SCHEMA_VERSION = 1;

export const DEFAULT_COACHING_TIME_ZONE =
  "America/Chicago";

export const COACHING_DURATIONS = [
  15,
  30,
  60,
] as const;

export type CoachingDuration =
  (typeof COACHING_DURATIONS)[number];

export type Weekday =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6;

export type AppointmentStatus =
  | "scheduled"
  | "completed"
  | "cancelled"
  | "no_show";

export interface WeeklyAvailability {
  id: string;
  weekday: Weekday;
  startTime: string;
  endTime: string;
}

export interface AvailabilityException {
  id: string;
  startAt: string;
  endAt: string;
  type: "unavailable" | "available";
  reason?: string;
}

export interface CoachingSchedule {
  schemaVersion: number;
  staffId: string;
  enabled: boolean;
  timeZone: string;
  weeklyAvailability: WeeklyAvailability[];
  exceptions: AvailabilityException[];
  allowedDurations: CoachingDuration[];
  minimumNoticeMinutes: number;
  bookingWindowDays: number;
  bufferMinutes: number;
  version: number;
  updatedAt: string;
}

export interface CoachingAppointment {
  schemaVersion: number;
  id: string;
  staffId: string;
  tiktokCreatorId: string;
  internalCreatorId: string;
  startAt: string;
  endAt: string;
  durationMinutes: CoachingDuration;
  status: AppointmentStatus;
  topic: string;
  createdByRole: "creator" | "staff";
  createdById: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string;
  cancelledById?: string;
  cancellationReason?: string;
  completedAt?: string;
  rescheduledFromId?: string;
  rescheduledToId?: string;
  rescheduledAt?: string;
  rescheduledById?: string;
  rescheduledByRole?: "creator" | "staff";
  reschedulingReason?: string;
  version: number;

}

export interface AvailableCoachingSlot {
  staffId: string;
  startAt: string;
  endAt: string;
  durationMinutes: CoachingDuration;
}

export const DEFAULT_COACHING_SETTINGS = {
  enabled: false,
  timeZone: DEFAULT_COACHING_TIME_ZONE,
  allowedDurations: [30] as CoachingDuration[],
  minimumNoticeMinutes: 120,
  bookingWindowDays: 30,
  bufferMinutes: 15,
};
