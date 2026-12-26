import "server-only";

import { getStaffSession } from "./auth";
import { getStaffDatabase } from "./db";
import { validStaffId } from "./accounts";
import type { StaffRole } from "./types";
import { getAgencyRoster } from "@/lib/roster/db";

export type EditableStaffRole = Exclude<StaffRole, "owner">;

const ROLES: EditableStaffRole[] = [
  "general_manager",
  "education_manager",
  "manager",
  "recruiter",
];

export async function updateStaffRole(
  staffId: string,
  expectedUpdatedAt: string,
  nextRole: EditableStaffRole,
  managementGroups: string[]
): Promise<void> {
  const owner = await getStaffSession();

  if (
    !owner ||
    owner.role !== "owner" ||
    owner.accessStatus !== "active" ||
    !validStaffId(staffId) ||
    staffId === owner.id ||
    !ROLES.includes(nextRole) ||
    typeof expectedUpdatedAt !== "string" ||
    expectedUpdatedAt.length > 50 ||
    !Array.isArray(managementGroups) ||
    managementGroups.length > 100 ||
    managementGroups.some(
      (group) =>
        typeof group !== "string" ||
        group.length > 200
    )
  ) {
    throw new Error("Invalid staff role change.");
  }

  let groups: string[] = [];
  let rosterImportId = "";

  if (nextRole === "manager") {
    const roster = await getAgencyRoster();

    if (!roster) {
      throw new Error("Agency roster unavailable.");
    }

    rosterImportId = roster.importId;

    const available = new Set(
      roster.creators
        .map((creator) => creator.group)
        .filter(
          (group) =>
            typeof group === "string" &&
            group.trim() &&
            group !== "Not in a group"
        )
    );

    groups = [...new Set(managementGroups)];

    if (
      !groups.length ||
      groups.some((group) => !available.has(group))
    ) {
      throw new Error("Select valid management groups.");
    }
  }

  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    namespace !== "production" &&
    namespace !== "development"
  ) {
    throw new Error("Invalid environment.");
  }

  const { redis, prefix } = getStaffDatabase();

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

    local targetRaw = redis.call("GET", KEYS[3])
    if not targetRaw then return -2 end

    local target = cjson.decode(targetRaw)

    local function validRole(role)
      return role == "manager" or
             role == "general_manager" or
             role == "education_manager" or
             role == "recruiter"
    end

    if target.id ~= ARGV[3] or
       target.id == owner.id or
       not validRole(target.role) or
       not validRole(ARGV[5]) or
       target.accessStatus ~= "active" or
       target.updatedAt ~= ARGV[4] then
      return -2
    end

    if type(target.sessionVersion) ~= "number" or
       target.sessionVersion < 0 or
       target.sessionVersion ~= math.floor(target.sessionVersion) or
       target.sessionVersion >= 9007199254740991 then
      return -2
    end

    local groups = cjson.decode(ARGV[6])

    if ARGV[5] == "manager" then
      local rosterRaw = redis.call("GET", KEYS[4])
      if not rosterRaw then return -3 end

      local roster = cjson.decode(rosterRaw)

      if roster.importId ~= ARGV[8] or #groups == 0 then
        return -3
      end

      for _, group in ipairs(groups) do
        local found = false

        if group == "" or group == "Not in a group" then
          return -3
        end

        for _, creator in ipairs(roster.creators) do
          if creator.group == group then
            found = true
            break
          end
        end

        if not found then return -3 end
      end
    else
      groups = {}
    end

    target.role = ARGV[5]
    target.managementGroups = groups
    target.sessionVersion = target.sessionVersion + 1
    target.updatedAt = ARGV[7]

    local encoded = cjson.encode(target)

    if next(groups) == nil then
      encoded = string.gsub(
        encoded,
        '"managementGroups":{}',
        '"managementGroups":[]',
        1
      )
    end

    redis.call("SET", KEYS[3], encoded)

    return 1
    `,
    [
      `${prefix}:owner`,
      `${prefix}:account:${owner.id}`,
      `${prefix}:account:${staffId}`,
      `pta:roster:v1:${namespace}:snapshot`,
    ],
    [
      owner.id,
      owner.sessionVersion,
      staffId,
      expectedUpdatedAt,
      nextRole,
      JSON.stringify(groups),
      new Date().toISOString(),
      rosterImportId,
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Staff role change rejected. Refresh and try again."
    );
  }
}
