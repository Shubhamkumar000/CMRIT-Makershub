import isMobilePhone from "validator/lib/isMobilePhone.js";
import { z } from "zod";
import { email, requiredString, requiredTrimmedString } from "./validation.js";

export const PASSWORD_MIN_LENGTH = 6;

export const registerSchema = z.object({
  name: requiredTrimmedString("Name is required"),
  email: email("Valid email is required"),
  password: z
    .string({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` })
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`),
  phone: z
    .string({ error: "Valid phone number required" })
    .refine((value) => isMobilePhone(value, "any"), "Valid phone number required")
    .optional(),
  usn: z.string().trim().optional(),
  branch: z.string().trim().optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: email("Valid email is required"),
  password: requiredString("Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const adminLoginSchema = z.object({
  username: requiredTrimmedString("Username is required"),
  password: requiredString("Password is required"),
});
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const forgotPasswordSchema = z.object({
  email: email("Valid email is required"),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  email: email("Valid email is required"),
  token: requiredTrimmedString("Reset code is required"),
  newPassword: z
    .string({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` })
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
