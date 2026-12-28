import "server-only";

export const ASSIGNMENT_AUTHORIZATION_LUA = `
local function canAccessAssignedCreator(staff, creator, assignmentsKey)
  if not staff or staff.accessStatus ~= 'active' then
    return false
  end

  if staff.role == 'owner' or
     staff.role == 'general_manager' or
     staff.role == 'education_manager' then
    return true
  end

  if staff.role ~= 'manager' then
    return false
  end

  local storageType = redis.call('TYPE', assignmentsKey).ok

  if storageType ~= 'none' and storageType ~= 'hash' then
    return false
  end

  local raw = redis.call(
    'HGET', assignmentsKey, creator.tiktokCreatorId
  )

  if raw then
    local ok, assignment = pcall(cjson.decode, raw)

    if not ok or type(assignment) ~= 'table' or
       assignment.schemaVersion ~= 1 or
       assignment.tiktokCreatorId ~= creator.tiktokCreatorId or
       type(assignment.staffId) ~= 'string' or
       #assignment.staffId < 3 or
       #assignment.staffId > 64 or
       not string.match(assignment.staffId, '^[a-z0-9_-]+$') or
       type(assignment.assignedBy) ~= 'string' or
       #assignment.assignedBy < 3 or
       #assignment.assignedBy > 64 or
       not string.match(assignment.assignedBy, '^[a-z0-9_-]+$') or
       type(assignment.assignedAt) ~= 'string' or
       type(assignment.reason) ~= 'string' or
       #assignment.reason > 500 or
       type(assignment.version) ~= 'number' or
       assignment.version < 1 or
       assignment.version > 9007199254740991 or
       assignment.version % 1 ~= 0 then
      return false
    end

    return assignment.staffId == staff.id
  end

  local group = creator.group

  if type(group) ~= 'string' then
    return false
  end

  group = string.match(group, '^%s*(.-)%s*$')

  if group == '' or
     string.lower(group) == 'not in a group' or
     group == "Nick's Group" then
    return false
  end

  if type(staff.managementGroups) ~= 'table' then
    return false
  end

  for _, allowedGroup in ipairs(staff.managementGroups) do
    if allowedGroup == group then
      return true
    end
  end

  return false
end
`;
