
export type StaffRole =
  | "owner"
  | "general_manager"
  | "manager"
  | "education_manager"
  | "recruiter";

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


export interface StaffInvitation {
  staffId: string;
  username: string;
  displayName: string;
  role: StaffRole;
  managementGroups: string[];
  tokenHash: string;
  createdAt: string;
  expiresAt: number;
  issuedBy: string;
}

export interface StaffAccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  managementGroups: string[];
  accessStatus: StaffAccessStatus;
  createdAt: string;
  updatedAt: string;
}

