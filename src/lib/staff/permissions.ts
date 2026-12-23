
import type { StaffAccount } from "./types";

export function hasActiveStaffAccess(
  account: StaffAccount
): boolean {
  return account.accessStatus === "active";
}

export function isOwner(
  account: StaffAccount
): boolean {
  return (
    hasActiveStaffAccess(account) &&
    account.role === "owner"
  );
}

export function hasAgencyWideAccess(
  account: StaffAccount
): boolean {
  return (
    hasActiveStaffAccess(account) &&
    (
      account.role === "owner" ||
      account.role === "general_manager"
    )
  );
}

export function canAccessManagementGroup(
  account: StaffAccount,
  group: string
): boolean {
  if (!hasActiveStaffAccess(account)) {
    return false;
  }

  if (hasAgencyWideAccess(account)) {
    return true;
  }

  if (
    account.role !== "manager" ||
    typeof group !== "string" ||
    !group.trim()
  ) {
    return false;
  }

  return account.managementGroups.includes(group);
}

export function canManageStaff(
  account: StaffAccount
): boolean {
  return isOwner(account);
}

export function canAccessBusinessFinances(
  account: StaffAccount
): boolean {
  return isOwner(account);
}
