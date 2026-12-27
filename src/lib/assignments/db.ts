import "server-only";

import { getStaffDatabase } from "@/lib/staff/db";

export function getAssignmentDatabase() {
  const { redis } = getStaffDatabase();
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  const prefix = `pta:assignments:v1:${namespace}`;

  return {
    redis,
    prefix,
    assignmentsKey: `${prefix}:creators`,
    historyKey: `${prefix}:history`,
    revisionKey: `${prefix}:revision`,
  };
}
