export type UserRole = "admin" | "operator" | "viewer";

export interface NexusUser {
  uid: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: Date;
  lastLoginAt: Date | null;
  active: boolean;
}

export type NexusUserDoc = Omit<NexusUser, "createdAt" | "lastLoginAt"> & {
  createdAt: string;
  lastLoginAt: string | null;
};
