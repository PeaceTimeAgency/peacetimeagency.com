
import type { StaffAccount } from "./types";

type StaffPermissionAccount = Pick<StaffAccount, "role" | "accessStatus" | "managementGroups">;

export function hasActiveStaffAccess(
  account: StaffPermissionAccount
): boolean {
  return account.accessStatus === "active";
}

export function isOwner(
  account: StaffPermissionAccount
): boolean {
  return (
    hasActiveStaffAccess(account) &&
    account.role === "owner"
  );
}

export function hasAgencyWideAccess(
  account: StaffPermissionAccount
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
  account: StaffPermissionAccount,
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
  account: StaffPermissionAccount
): boolean {
  return isOwner(account);
}

export function canAccessBusinessFinances(
  account: StaffPermissionAccount
): boolean {
  return isOwner(account);
}
