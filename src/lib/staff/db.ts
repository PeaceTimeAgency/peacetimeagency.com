
import { Redis } from "@upstash/redis";

export function getStaffDatabase() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (!url || !token) {
    throw new Error("Staff account database unavailable.");
  }

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error("Invalid staff account environment.");
  }

  return {
    redis: new Redis({ url, token }),
    prefix: `pta:staff-auth:v1:${namespace}`,
    cookieName: `__Host-pta-staff-${namespace}`,
  };
}
