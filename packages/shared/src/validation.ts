import { z } from "zod";

// Required string: rejects missing/non-string values and empty strings with the same message.
export const requiredString = (message: string) => z.string({ error: message }).min(1, message);

// Required string that is trimmed first, so whitespace-only input is rejected and the stored value is trimmed.
export const requiredTrimmedString = (message: string) => z.string({ error: message }).trim().min(1, message);

// Optional string that, when provided, must not be empty.
export const optionalNonEmptyString = (message: string) => z.string({ error: message }).min(1, message).optional();

// Accepts a number, or a string that is a plain decimal number (e.g. form input "150"), and outputs a number.
export const numeric = (message: string) =>
  z
    .union([z.number({ error: message }), z.string({ error: message }).regex(/^[+-]?(\d+\.?\d*|\.\d+)$/, message)], {
      error: message,
    })
    .transform(Number);

// Accepts a non-negative integer, or a string containing one, and outputs a number.
export const nonNegativeInt = (message: string) =>
  z
    .union([z.number().int(message).min(0, message), z.string().regex(/^\+?\d+$/, message)], { error: message })
    .transform(Number);

export const email = (message: string) => z.email({ error: message });

// Type guard: narrows an arbitrary string (e.g. a query parameter) to one of a fixed list of values.
export const isOneOf = <const T extends readonly string[]>(values: T, value: unknown): value is T[number] =>
  typeof value === "string" && (values as readonly string[]).includes(value);

export const oneOf = <const T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z.enum(values, { error: message });
