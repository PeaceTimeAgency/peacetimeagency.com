
export type StaffRole =
  | "owner"
  | "general_manager"
  | "manager";

export type StaffAccessStatus =
  | "active"
  | "suspended"
  | "removed";

export interface StaffAccount {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  managementGroups: string[];
  passwordHash: string;
  accessStatus: StaffAccessStatus;
  sessionVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaffSession {
  staffId: string;
  sessionVersion: number;
  expiresAt: number;
}
