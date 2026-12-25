import type { AuthUser, Department, UserAccountType, UserRole, UserStatus } from "@makershub/shared";
import { isProfileComplete, type User, type UserDocument } from "./user.model.js";

type UserLike = Pick<UserDocument, "_id" | "createdAt"> & User;

// The user as returned to its owner and to admins. Never includes the password or verification secrets.
export const toAuthUser = (user: UserLike): AuthUser => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified,
  pendingEmail: user.pendingEmail ?? null,
  accountType: (user.accountType ?? null) as UserAccountType | null,
  roles: [...(user.roles ?? [])] as UserRole[],
  status: (user.status ?? "active") as UserStatus,
  profileComplete: isProfileComplete(user),
  phone: user.phone ?? undefined,
  usn: user.usn ?? undefined,
  department: (user.department ?? undefined) as Department | undefined,
  hodName: user.hodName ?? undefined,
  institution: user.institution ?? undefined,
  place: user.place ?? undefined,
  visitPurpose: user.visitPurpose ?? undefined,
  isCmritStudent: user.isCmritStudent,
  createdAt: user.createdAt.toISOString(),
});
