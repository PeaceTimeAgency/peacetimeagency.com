import "server-only";

import {
  BACKSTAGE_AUTHORIZATION_LUA
} from "./backstage-authorization-lua";

import {
  BACKSTAGE_ATOMIC_WRITE
} from "@/lib/analytics/backstage-atomic";

export const BACKSTAGE_AUTHORIZED_SAVE_LUA = `
${BACKSTAGE_AUTHORIZATION_LUA}

if not verifyBackstageSession(
  KEYS[11], ARGV[4], ARGV[5]
) then
  return {"unauthorized"}
end

local authorization = authorizeBackstageWrite(
  KEYS[4],
  KEYS[5],
  KEYS[6],
  KEYS[7],
  KEYS[8],
  KEYS[9],
  ARGV[4],
  ARGV[5],
  ARGV[6],
  ARGV[7],
  ARGV[8],
  ARGV[9],
  ARGV[10],
  ARGV[11]
)

if authorization ~= "authorized" then
  return {authorization}
end

if redis.call("EXISTS", KEYS[10]) ~= 0 then
  return {"invalid_audit"}
end

local ok, audit = pcall(cjson.decode, ARGV[12])

if not ok or type(audit) ~= "table" then
  return {"invalid_audit"}
end

if audit.staffId ~= ARGV[4]
  or audit.staffRole ~= ARGV[6]
  or audit.rosterImportId ~= ARGV[7]
  or audit.tiktokCreatorId ~= ARGV[8]
  or audit.internalId ~= ARGV[9]
  or type(audit.importId) ~= "string"
  or type(audit.importedAt) ~= "string"
  or audit.source ~= "backstage-html" then
  return {"invalid_audit"}
end

local function saveAnalytics()
  ${BACKSTAGE_ATOMIC_WRITE}
end

local result = saveAnalytics()

if result[1] ~= "saved"
  and result[1] ~= "unchanged" then
  return result
end

audit.status = result[1]
audit.revisionBefore = ARGV[1]
audit.revisionAfter = result[2]
audit.dailyRecordsWritten = tonumber(result[3]) or 0
audit.monthlyRecordsWritten = tonumber(result[4]) or 0

redis.call("SET", KEYS[10], cjson.encode(audit))
redis.call("DEL", KEYS[9])

return result
`;
