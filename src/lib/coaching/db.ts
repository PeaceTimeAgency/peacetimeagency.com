
import "server-only";

import { Redis } from "@upstash/redis";

export function getCoachingDatabase() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const namespace =
    process.env.PTA_ANALYTICS_NAMESPACE;

  if (!url || !token) {
    throw new Error(
      "Coaching database is unavailable."
    );
  }

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error(
      "Invalid coaching environment."
    );
  }

  return {
    redis: new Redis({ url, token }),
    prefix: `pta:coaching:v1:${namespace}`,
  };
}

function validateId(id: string): string {
  if (
    typeof id !== "string" ||
    !id.trim() ||
    id.length > 200
  ) {
    throw new Error("Invalid coaching identity.");
  }

  return encodeURIComponent(id);
}

export function getCoachingKeys(prefix: string) {
  return { 
    note: (noteId: string) =>
      `${prefix}:note:${encodeURIComponent(noteId)}`,

    creatorNotes: (tiktokCreatorId: string) =>
      `${prefix}:creator-notes:${encodeURIComponent(tiktokCreatorId)}`,

    sharedCreatorNotes: (tiktokCreatorId: string) =>
      `${prefix}:shared-creator-notes:${encodeURIComponent(tiktokCreatorId)}`,

    schedule: (staffId: string) =>
      `${prefix}:schedule:${validateId(staffId)}`,

    appointment: (appointmentId: string) =>
      `${prefix}:appointment:${validateId(appointmentId)}`,

    staffAppointments: (staffId: string) =>
      `${prefix}:staff-appointments:${validateId(staffId)}`,

    creatorAppointments: (creatorId: string) =>
      `${prefix}:creator-appointments:${validateId(creatorId)}`,

    agencyAppointments:
      `${prefix}:agency-appointments`,

    audit: (eventId: string) =>
      `${prefix}:audit:${validateId(eventId)}`,
  };
}
