// Household roles and what each may do. Change permissions here, nowhere else.
export const ROLES = ["owner", "admin", "caregiver", "viewer"] as const;
export type Role = (typeof ROLES)[number];
export type Permission = "read" | "write" | "manageMembers" | "export" | "manageHousehold";

const allowed: Record<Role, Permission[]> = {
  owner: ["read", "write", "manageMembers", "export", "manageHousehold"],
  admin: ["read", "write", "manageMembers", "export"],
  caregiver: ["read", "write"],
  viewer: ["read"],
};

export const isRole = (value: unknown): value is Role => typeof value === "string" && (ROLES as readonly string[]).includes(value);
export const can = (role: Role, permission: Permission) => allowed[role].includes(permission);

// Which roles a manager may hand out or remove. Only the owner manages admins;
// nobody can add, demote or remove the owner through member management.
export function canAssign(actor: Role, target: Role): boolean {
  if (target === "owner") return false;
  if (actor === "owner") return true;
  if (actor === "admin") return target === "caregiver" || target === "viewer";
  return false;
}
