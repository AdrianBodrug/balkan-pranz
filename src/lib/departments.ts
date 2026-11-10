import type { T } from "./i18n";

export const DEPARTMENTS = ["office", "lab", "it", "production-1", "logistics"] as const;
export type Department = (typeof DEPARTMENTS)[number];

const aliases = new Map<string, Department>([
  ["oficiu", "office"],
  ["birou", "office"],
  ["laborator", "lab"],
  ["laboratory", "lab"],
  ["zona de productie 1", "production-1"],
  ["production zone 1", "production-1"],
  ["logistica", "logistics"],
]);

export function departmentId(value: string | null | undefined): Department | undefined {
  if (typeof value !== "string" || !value) return;
  const key = value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return DEPARTMENTS.find((id) => id === key) ?? aliases.get(key);
}

export function departmentName(value: string | null | undefined, t: T): string {
  const id = departmentId(value);
  return id ? t(`dept.${id}`) : value || t("dept.unassigned");
}
