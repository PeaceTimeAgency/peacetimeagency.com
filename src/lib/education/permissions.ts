import type { StaffAccount } from "@/lib/staff/types";

type EducationStaff = Pick<
  StaffAccount,
  "role" | "accessStatus"
>;

export function canManageEducation(
  staff: EducationStaff | null
): boolean {
  return (
    staff !== null &&
    staff.accessStatus === "active" &&
    (
      staff.role === "owner" ||
      staff.role === "general_manager" ||
      staff.role === "education_manager"
    )
  );
}
