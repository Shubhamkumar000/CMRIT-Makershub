import crypto from "node:crypto";

export const sha256Hex = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

// Compares two strings in constant time so response timing does not leak how much of a secret matched.
export const safeEqual = (a: string, b: string) => {
  const digestA = crypto.createHash("sha256").update(a).digest();
  const digestB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
};

// Six-digit numeric code from a cryptographically secure source.
export const randomSixDigitCode = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
