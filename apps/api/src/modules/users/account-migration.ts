// Phase 2 account upgrade: pure logic, used by scripts/migrations/001-account-types.ts and tested on its own.

export type LegacyUserDoc = {
  searchText?: string | null;
  role?: string | null;
  accountType?: string | null;
  roles?: string[] | null;
  status?: string | null;
  emailVerified?: boolean | null;
  name?: string | null;
  email?: string | null;
  pendingEmail?: string | null;
  phone?: string | null;
  usn?: string | null;
  department?: string | null;
  hodName?: string | null;
  institution?: string | null;
  place?: string | null;
  visitPurpose?: string | null;
};

const searchTextFor = (doc: LegacyUserDoc) =>
  [
    doc.name,
    doc.email,
    doc.pendingEmail,
    doc.phone,
    doc.usn,
    doc.department,
    doc.hodName,
    doc.institution,
    doc.place,
    doc.visitPurpose,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

// The fields to $set to bring one user up to date, or null if nothing changes.
// Students are not given an account type: they choose it themselves via "Complete your profile".
export function planAccountUpgrade(doc: LegacyUserDoc): Record<string, unknown> | null {
  const set: Record<string, unknown> = {};

  if (doc.role === "admin" && doc.accountType !== "admin") {
    set.accountType = "admin";
    set.emailVerified = true;
  }
  // The complete role list is set in one go (MongoDB cannot $set and $addToSet the same field together).
  const roles = [...(doc.roles ?? [])];
  if (doc.role === "msme" && !roles.includes("msme")) roles.push("msme");
  if (doc.roles == null || roles.length !== doc.roles.length) set.roles = roles;
  if (doc.status == null) set.status = "active";
  if (doc.emailVerified == null && set.emailVerified === undefined) set.emailVerified = false;

  const searchText = searchTextFor(doc);
  if (doc.searchText !== searchText) set.searchText = searchText;

  return Object.keys(set).length > 0 ? set : null;
}
