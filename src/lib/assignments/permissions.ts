import type { StaffAccount } from "@/lib/staff/types";
import type { CreatorAssignment } from "./types";
import { normalizeManagementGroup } from "./types";

export function canManageAssignments(
  staff: Omit<StaffAccount, "passwordHash">
): boolean {
  return (
    staff.accessStatus === "active" &&
    (
      staff.role === "owner" ||
      staff.role === "general_manager"
    )
  );
}

export function canReceiveAssignment(
  staff: Omit<StaffAccount, "passwordHash">
): boolean {
  return (
    staff.accessStatus === "active" &&
    (
      staff.role === "owner" ||
      staff.role === "general_manager" ||
      staff.role === "manager"
    )
  );
}

export function canAccessAssignedCreator(
  staff: Omit<StaffAccount, "passwordHash">,
  group: string | null,
  assignment: CreatorAssignment | null
): boolean {
  if (staff.accessStatus !== "active") {
    return false;
  }

  if (
    staff.role === "owner" ||
    staff.role === "general_manager" ||
    staff.role === "education_manager"
  ) {
    return true;
  }

  if (staff.role !== "manager") {
    return false;
  }

  if (assignment) {
    return assignment.staffId === staff.id;
  }

  const normalized = normalizeManagementGroup(group);

  if (normalized === "Nick's Group") {
    return false;
  }

  return staff.managementGroups.includes(normalized);
}
