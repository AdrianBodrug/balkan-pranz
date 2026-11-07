import type { Role } from "./db/schema";

/**
 * employee   – orders lunch
 * caterer    – menu editor + order lists
 * accounting – everything in /admin; manages employee and caterer accounts
 * admin      – same as accounting, and also manages accounting and admin accounts
 */
export const ROLES: Role[] = ["employee", "accounting", "admin", "caterer"];
export const STAFF_ROLES: Role[] = ["accounting", "admin"];
export const isStaff = (r: Role | undefined | null): boolean => r === "accounting" || r === "admin";

const MANAGEABLE: Record<Role, Role[]> = {
  admin: ["employee", "caterer", "accounting", "admin"],
  accounting: ["employee", "caterer"],
  employee: [],
  caterer: [],
};
/** Roles an account of role `actor` may create, edit and reset passwords for. */
export const manageableRoles = (actor: Role): Role[] => MANAGEABLE[actor];
export const canManage = (actor: Role, target: Role) => MANAGEABLE[actor].includes(target);
