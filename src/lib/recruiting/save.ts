import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { getStaffSession } from "@/lib/staff/auth";
import { getStaffDatabase } from "@/lib/staff/db";
import { previewRecruitingImport } from "./preview";
import type { RecruitingRecord } from "./types";

export function recruitingPreviewFingerprint(
  preview: Awaited<ReturnType<typeof previewRecruitingImport>>
) {
  return createHash("sha256")
    .update(JSON.stringify(preview))
    .digest("hex");
}

export async function createRecruitingPreviewToken(
  preview: Awaited<ReturnType<typeof previewRecruitingImport>>
) {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  if (!preview.canConfirm) return "";

  const { redis, prefix } = getStaffDatabase();
  const token = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(token).digest("hex");

  const revision = await redis.get<string>(
    `${prefix}:recruiting:revision:${preview.period.key}`
  );

  const payload = {
    ownerId: owner.id,
    sessionVersion: owner.sessionVersion,
    fingerprint: recruitingPreviewFingerprint(preview),
    periodKey: preview.period.key,
    revision: revision ?? "",
  };

  await redis.set(
    `${prefix}:recruiting:preview:${digest}`,
    payload,
    { ex: 900 }
  );

  return token;
}

export async function saveRecruitingImport(
  raw: string,
  periodStart: string,
  periodEnd: string,
  previewToken: string
) {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active"
  ) {
    throw new Error("Owner authorization required.");
  }

  const preview = await previewRecruitingImport(
    raw,
    periodStart,
    periodEnd
  );

  if (
    !preview.canConfirm ||
    typeof previewToken !== "string" ||
    !/^[a-f0-9]{64}$/.test(previewToken)
  ) {
    throw new Error("Report changed. Generate a new preview.");
  }

  const importedAt = new Date().toISOString();

  const records: RecruitingRecord[] = preview.matched.map(
    (row) => ({
      staffId: row.staffId,
      email: row.email,
      group: row.group,
      newCreators: row.newCreators,
      goLiveRate: row.goLiveRate,
      declineRate: row.declineRate,
      expirationRate: row.expirationRate,
      periodStart,
      periodEnd,
      importedAt,
    })
  );

  const { redis, prefix } = getStaffDatabase();

  const digest = createHash("sha256")
    .update(previewToken)
    .digest("hex");

  const tokenKey = `${prefix}:recruiting:preview:${digest}`;

  const revisionKey =
    `${prefix}:recruiting:revision:${preview.period.key}`;

  const nextRevision = randomBytes(32).toString("hex");

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then
      return -1
    end

    local ownerRaw = redis.call("GET", KEYS[2])
    if not ownerRaw then return -1 end

    local owner = cjson.decode(ownerRaw)

    if owner.id ~= ARGV[1] or
       owner.role ~= "owner" or
       owner.accessStatus ~= "active" or
       owner.sessionVersion ~= tonumber(ARGV[2]) then
      return -1
    end

    local tokenRaw = redis.call("GET", KEYS[7])
    if not tokenRaw then return -5 end

    local token = cjson.decode(tokenRaw)

    if token.ownerId ~= ARGV[1] or
       token.sessionVersion ~= tonumber(ARGV[2]) or
       token.fingerprint ~= ARGV[5] or
       token.periodKey ~= ARGV[4] then
      return -5
    end

    local revision = redis.call("GET", KEYS[8]) or ""

    if revision ~= token.revision then
      return -6
    end

    local records = cjson.decode(ARGV[3])

    if #records < 1 or #records > 100 then
      return -2
    end

    local seen = {}

    for i, record in ipairs(records) do
      if seen[record.staffId] then
        return -2
      end

      seen[record.staffId] = true

      local accountRaw = redis.call("GET", KEYS[8 + i])
      if not accountRaw then return -3 end

      local account = cjson.decode(accountRaw)

      if account.id ~= record.staffId or
         account.accessStatus ~= "active" then
        return -3
      end

      if redis.call(
        "HGET", KEYS[3], record.staffId
      ) ~= record.email then
        return -3
      end

      if redis.call(
        "HGET", KEYS[4], record.email
      ) ~= record.staffId then
        return -3
      end
    end

    local recordType = redis.call("TYPE", KEYS[5]).ok
    local periodType = redis.call("TYPE", KEYS[6]).ok

    if recordType ~= "none" and recordType ~= "hash" then
      return -4
    end

    if periodType ~= "none" and periodType ~= "set" then
      return -4
    end

    if redis.call("SISMEMBER", KEYS[6], ARGV[4]) == 0 and
       redis.call("SCARD", KEYS[6]) >= 2000 then
      return -7
    end

    local previousRecords = redis.call("HGETALL", KEYS[5])

    for _, record in ipairs(records) do
      for i = 1, #previousRecords, 2 do
        local previous = cjson.decode(previousRecords[i + 1])

        if previous.email == record.email and
           previous.staffId ~= record.staffId then
          return -8
        end
      end
    end

    for _, record in ipairs(records) do
      redis.call(
        "HSET",
        KEYS[5],
        record.staffId,
        cjson.encode(record)
      )
    end

    redis.call("SADD", KEYS[6], ARGV[4])

    redis.call("SET", KEYS[8], ARGV[6])
    redis.call("DEL", KEYS[7])

    return #records
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${owner.id}`,
      `${prefix}:recruiting:identities`,
      `${prefix}:recruiting:emails`,
      `${prefix}:recruiting:period:${preview.period.key}`,
      `${prefix}:recruiting:periods`,
      tokenKey,
      revisionKey,
      ...records.map(
        (record) => `${prefix}:account:${record.staffId}`
      ),
    ],
    [
      owner.id,
      owner.sessionVersion,
      JSON.stringify(records),
      preview.period.key,
      recruitingPreviewFingerprint(preview),
      nextRevision,
    ]
  );

  if (result !== records.length) {
    throw new Error(
      "Import rejected. Verify staff mappings and generate a new preview."
    );
  }

  return {
    savedRecords: result,
    periodStart,
    periodEnd,
    importedAt,
  };
}
