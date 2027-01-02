import "server-only";
import { redis } from "@/lib/redis";

export function getEducationStorage() {
  const environment = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    throw new Error("Education database is unavailable.");
  }

  if (
    environment !== "production" &&
    environment !== "development"
  ) {
    throw new Error("Education environment is not configured.");
  }

  return {
    redis,
    lessonsKey: `pta:education:v1:${environment}:lessons`,
  };
}
