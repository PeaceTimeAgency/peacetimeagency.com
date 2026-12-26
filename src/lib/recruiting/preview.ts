import "server-only";

import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDirectory } from "@/lib/staff/directory";
import { getRecruitingIdentities } from "./identity";
import { parseRecruitingReport } from "./parser";
import { validateRecruitingPeriod } from "./period";

export async function previewRecruitingImport(
  raw: string,
  periodStart: string,
  periodEnd: string
) {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  const period = validateRecruitingPeriod(
    periodStart,
    periodEnd
  );

  const parsed = parseRecruitingReport(raw);

  const [directory, identities] = await Promise.all([
    getStaffDirectory(),
    getRecruitingIdentities(),
  ]);

  const emailMap = new Map<string, string>();

  for (const [staffId, email] of Object.entries(identities)) {
    if (emailMap.has(email)) {
      throw new Error("Duplicate recruiting identity.");
    }

    emailMap.set(email, staffId);
  }

  const matched = [];
  const unmatched = [];

  for (const row of parsed.rows) {
    const staffId = emailMap.get(row.email);

    const account = directory.find(
      (item) =>
        item.id === staffId &&
        item.accessStatus === "active"
    );

    if (!account) {
      unmatched.push(row);
      continue;
    }

    matched.push({
      ...row,
      staffId: account.id,
      displayName: account.displayName,
      role: account.role,
      periodStart: period.start,
      periodEnd: period.end,
    });
  }

  return {
    period,
    matched,
    unmatched,
    errors: parsed.errors,
    summary: {
      parsedRows: parsed.rows.length,
      matchedRows: matched.length,
      unmatchedRows: unmatched.length,
      invalidRows: parsed.errors.length,
      matchedNewCreators: matched.reduce(
        (total, row) => total + row.newCreators.value,
        0
      ),
    },
    canConfirm:
      matched.length > 0 &&
      parsed.errors.length === 0 &&
      unmatched.length === 0,
  };
}
