import isMobilePhoneModule from "validator/lib/isMobilePhone.js";
import { z } from "zod";
import { email, requiredString, requiredTrimmedString } from "./validation.js";

// validator is CommonJS. Depending on the runtime (Vite, Vitest, Node running the bundled API), the default
// import is either the function itself or a module wrapper whose `default` is the function.
const isMobilePhone: typeof isMobilePhoneModule =
  (isMobilePhoneModule as unknown as { default?: typeof isMobilePhoneModule }).default ?? isMobilePhoneModule;

// Who someone is. Chosen at registration (admin is the configured system account, never self-service).
export const ACCOUNT_TYPES = ["student", "faculty", "visitor"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const USER_ACCOUNT_TYPES = [...ACCOUNT_TYPES, "admin"] as const;
export type UserAccountType = (typeof USER_ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  student: "Student",
  faculty: "Faculty",
  visitor: "Others",
};

// What someone can additionally do, on top of their account type. An account may hold several.
export const USER_ROLES = ["msme"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["active", "blocked"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const DEPARTMENTS = ["CSE", "ISE", "CSDS", "AIML", "CSE(AIML)", "AIDS", "ECE"] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const CMRIT_EMAIL_DOMAIN = "cmrit.ac.in";
export const isCmritEmail = (value: string) => value.trim().toLowerCase().endsWith(`@${CMRIT_EMAIL_DOMAIN}`);
// Students and faculty must prove they are from CMRIT with a college email address.
export const requiresCmritEmail = (type: AccountType) => type === "student" || type === "faculty";
export const CMRIT_EMAIL_REQUIRED_MESSAGE = `Use your @${CMRIT_EMAIL_DOMAIN} email address`;

export const PASSWORD_RULES_MESSAGE =
  "Password must be at least 8 characters and include an uppercase letter, a lowercase letter and a number";

export const passwordSchema = z
  .string({ error: PASSWORD_RULES_MESSAGE })
  .min(8, PASSWORD_RULES_MESSAGE)
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Z]/, PASSWORD_RULES_MESSAGE)
  .regex(/[a-z]/, PASSWORD_RULES_MESSAGE)
  .regex(/\d/, PASSWORD_RULES_MESSAGE);

const phoneSchema = z
  .string({ error: "Phone number is required" })
  .trim()
  .min(1, "Phone number is required")
  .refine((value) => isMobilePhone(value, "any"), "Enter a valid phone number");

const nameSchema = requiredTrimmedString("Name is required").pipe(z.string().max(100, "Name is too long"));
const shortText = (message: string) => requiredTrimmedString(message).pipe(z.string().max(200, "This is too long"));

// Details every account type shares.
const commonProfile = {
  name: nameSchema,
  email: email("Valid email is required").transform((value) => value.trim().toLowerCase()),
  phone: phoneSchema,
};

// Details that depend on the account type.
const studentDetails = { accountType: z.literal("student"), usn: shortText("USN is required") };
const facultyDetails = {
  accountType: z.literal("faculty"),
  department: z.enum(DEPARTMENTS, { error: "Choose your department" }),
  hodName: shortText("HOD name is required"),
};
const visitorDetails = {
  accountType: z.literal("visitor"),
  institution: shortText("Institution is required"),
  place: shortText("Place is required"),
  visitPurpose: shortText("Tell us the purpose of your visit"),
};

type HasTypeAndEmail = { accountType: AccountType; email: string };
const cmritEmailRule = <T extends HasTypeAndEmail>(value: T, ctx: z.RefinementCtx) => {
  if (requiresCmritEmail(value.accountType) && !isCmritEmail(value.email)) {
    ctx.addIssue({ code: "custom", path: ["email"], message: CMRIT_EMAIL_REQUIRED_MESSAGE });
  }
};

const profileVariants = <Extra extends z.ZodRawShape>(extra: Extra) =>
  z.discriminatedUnion(
    "accountType",
    [
      z.object({ ...studentDetails, ...commonProfile, ...extra }),
      z.object({ ...facultyDetails, ...commonProfile, ...extra }),
      z.object({ ...visitorDetails, ...commonProfile, ...extra }),
    ],
    { error: "Choose Student, Faculty or Others" },
  );

export const registerSchema = profileVariants({ password: passwordSchema }).superRefine(cmritEmailRule);
export type RegisterInput = z.infer<typeof registerSchema>;

// The full profile, as edited on "My profile" or "Complete your profile".
export const updateProfileSchema = profileVariants({}).superRefine(cmritEmailRule);
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const loginSchema = z.object({
  email: email("Valid email is required"),
  // Not checked against the password rules: older accounts keep their passwords until they change them.
  password: requiredString("Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const adminLoginSchema = z.object({
  username: requiredTrimmedString("Username is required"),
  password: requiredString("Password is required"),
});
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const emailOnlySchema = z.object({ email: email("Valid email is required") });
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;

export const verifyEmailSchema = z.object({ token: requiredTrimmedString("Verification link is invalid") });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resetPasswordSchema = z.object({
  email: email("Valid email is required"),
  token: requiredTrimmedString("Reset code is required"),
  newPassword: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Changing the password while logged in: an emailed code when email is set up, otherwise the current password.
export const changePasswordSchema = z.object({
  newPassword: passwordSchema,
  code: z.string().trim().optional(),
  currentPassword: z.string().optional(),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// The user as the API returns it to its owner (and to admins).
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  pendingEmail: string | null;
  accountType: UserAccountType | null;
  roles: UserRole[];
  status: UserStatus;
  profileComplete: boolean;
  phone?: string;
  usn?: string;
  department?: Department;
  hodName?: string;
  institution?: string;
  place?: string;
  visitPurpose?: string;
  isCmritStudent: boolean;
  createdAt: string;
};

// Admin users screen.
export const ADMIN_USERS_PAGE_SIZE = 50;

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  accountType: z.enum(USER_ACCOUNT_TYPES).optional(),
  verified: z.enum(["true", "false"]).optional(),
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(USER_ROLES).optional(),
  cursor: z.string().optional(),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export const setUserStatusSchema = z.object({
  status: z.enum(USER_STATUSES, { error: "Invalid status" }),
  reason: z.string().trim().max(500, "Reason is too long").optional(),
});
export type SetUserStatusInput = z.infer<typeof setUserStatusSchema>;
