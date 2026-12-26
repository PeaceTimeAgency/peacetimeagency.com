import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { getStaffAccountById, validStaffId } from "@/lib/staff/accounts";
import { validateRecruitingPeriod } from "./period";
import type { RecruitingRecord } from "./types";

async function requireStaff() {
  const staff = await getStaffSession();

  if (!staff || staff.accessStatus !== "active") {
    throw new Error("Staff authorization required.");
  }

  return staff;
}

function safeRecord(record: RecruitingRecord) {
  return {
    staffId: record.staffId,
    periodStart: record.periodStart,
    periodEnd: record.periodEnd,
    newCreators: record.newCreators,
    goLiveRate: record.goLiveRate,
    declineRate: record.declineRate,
    expirationRate: record.expirationRate,
    importedAt: record.importedAt,
  };
}

export async function getRecruitingPeriods() {
  await requireStaff();

  const { redis, prefix } = getStaffDatabase();
  const key = `${prefix}:recruiting:periods`;

  const count = await redis.scard(key);

  if (count > 2000) {
    throw new Error("Reporting period limit exceeded.");
  }

  const periods = await redis.smembers<string[]>(key);

  return periods
    .map((value) => {
      const [start, end] = value.split(":");

      try {
        const period = validateRecruitingPeriod(start, end);
        return period.key === value ? period : null;
      } catch {
        return null;
      }
    })
    .filter((period) => period !== null)
    .sort(
      (a, b) =>
        b.end.localeCompare(a.end) ||
        a.start.localeCompare(b.start)
    );
}

export async function getMyRecruitingStats(
  start: string,
  end: string
) {
  const staff = await requireStaff();
  const period = validateRecruitingPeriod(start, end);
  const { redis, prefix } = getStaffDatabase();

  const record = await redis.hget<RecruitingRecord>(
    `${prefix}:recruiting:period:${period.key}`,
    staff.id
  );

  if (!record) return null;

  if (
    record.staffId !== staff.id ||
    record.periodStart !== start ||
    record.periodEnd !== end
  ) {
    throw new Error("Invalid recruiting record.");
  }

  return safeRecord(record);
}

export async function getAgencyRecruitingStats(
  start: string,
  end: string
) {
  const staff = await requireStaff();

  if (
    staff.role !== "owner" &&
    staff.role !== "general_manager"
  ) {
    throw new Error("Agency recruiting authorization required.");
  }

  const period = validateRecruitingPeriod(start, end);
  const { redis, prefix } = getStaffDatabase();
  const key = `${prefix}:recruiting:period:${period.key}`;

  if (await redis.hlen(key) > 100) {
    throw new Error("Recruiting record limit exceeded.");
  }

  const records =
    await redis.hgetall<Record<string, RecruitingRecord>>(key)
    ?? {};

  const rows = await Promise.all(
    Object.entries(records).map(async ([staffId, record]) => {
      if (
        !validStaffId(staffId) ||
        record.staffId !== staffId ||
        record.periodStart !== start ||
        record.periodEnd !== end
      ) {
        throw new Error("Invalid recruiting record.");
      }

      const account = await getStaffAccountById(staffId);

      return {
        ...safeRecord(record),
        displayName: account?.displayName ?? "Former staff member",
        role: account?.role ?? null,
        accessStatus: account?.accessStatus ?? "removed",
      };
    })
  );

  const current = await requireStaff();

  if (
    current.id !== staff.id ||
    current.sessionVersion !== staff.sessionVersion ||
    !["owner", "general_manager"].includes(current.role)
  ) {
    throw new Error("Agency recruiting access changed.");
  }

  return rows.sort(
    (a, b) =>
      b.newCreators.value - a.newCreators.value ||
      a.displayName.localeCompare(b.displayName)
  );
}
