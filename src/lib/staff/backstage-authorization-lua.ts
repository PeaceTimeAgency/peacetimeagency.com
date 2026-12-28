import "server-only";

import {
  ASSIGNMENT_AUTHORIZATION_LUA
} from "@/lib/assignments/authorization-lua";

export const BACKSTAGE_AUTHORIZATION_LUA = `
${ASSIGNMENT_AUTHORIZATION_LUA}

local function readBackstageObject(key)
  if redis.call("TYPE", key).ok ~= "string" then
    return nil
  end

  local raw = redis.call("GET", key)

  if not raw then
    return nil
  end

  local ok, value = pcall(cjson.decode, raw)

  if not ok or type(value) ~= "table" then
    return nil
  end

  return value
end

local function verifyBackstageSession(
  sessionKey, staffId, sessionVersion
)
  local session = readBackstageObject(sessionKey)

  if not session
    or session.staffId ~= staffId
    or session.sessionVersion ~= tonumber(sessionVersion)
    or type(session.expiresAt) ~= "number"
    or session.expiresAt ~= math.floor(session.expiresAt)
    or session.expiresAt > 9007199254740991 then
    return false
  end

  local clock = redis.call("TIME")
  local now = tonumber(clock[1]) * 1000
    + math.floor(tonumber(clock[2]) / 1000)

  if session.expiresAt <= now then
    return false
  end

  return true
end

local function authorizeBackstageWrite(
  staffKey,
  rosterKey,
  forwardKey,
  reverseKey,
  assignmentsKey,
  previewKey,
  staffId,
  sessionVersion,
  staffRole,
  rosterImportId,
  tiktokCreatorId,
  internalId,
  username,
  fingerprint
)
  local staff = readBackstageObject(staffKey)

  if not staff
    or staff.id ~= staffId
    or staff.accessStatus ~= "active"
    or staff.sessionVersion ~= tonumber(sessionVersion)
    or staff.role ~= staffRole then
    return "unauthorized"
  end

  local roster = readBackstageObject(rosterKey)

  if not roster
    or roster.importId ~= rosterImportId
    or type(roster.creators) ~= "table" then
    return "roster_changed"
  end

  local creator = nil
  local matches = 0

  for _, item in ipairs(roster.creators) do
    if type(item) == "table"
      and item.tiktokCreatorId == tiktokCreatorId then
      creator = item
      matches = matches + 1
    end
  end

  if matches ~= 1
    or not creator
    or creator.username ~= username then
    return "roster_changed"
  end

  if not canAccessAssignedCreator(
    staff, creator, assignmentsKey
  ) then
    return "unauthorized"
  end

  local forward = readBackstageObject(forwardKey)
  local reverse = readBackstageObject(reverseKey)

  if not forward or not reverse
    or forward.tiktokCreatorId ~= tiktokCreatorId
    or reverse.tiktokCreatorId ~= tiktokCreatorId
    or forward.internalId ~= internalId
    or reverse.internalId ~= internalId then
    return "identity_changed"
  end

  if redis.call("TYPE", previewKey).ok ~= "string" then
    return "invalid_confirmation"
  end

  local stored = redis.call("GET", previewKey)

  if not stored or stored ~= fingerprint then
    return "invalid_confirmation"
  end

  return "authorized"
end
`;
