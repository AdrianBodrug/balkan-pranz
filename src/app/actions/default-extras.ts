"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { getDefaultExtras, saveDefaultExtras } from "@/lib/default-extras";
import { cleanVariants, type VariantInput } from "@/lib/variants";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";

export type DefaultExtraInput = { nameRo: string; nameRu: string; nameEn: string; price: string; variants: VariantInput[] };
type Res = { ok: true } | { ok: false; error: "forbidden" | "invalid" | "nameRequired" };

async function editor() {
  const me = await getCurrentUser();
  return me && (isStaff(me.role) || me.role === "caterer") ? me : null;
}

const name = (s: string) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, 40) || null;
const price = (s: string) => {
  const n = Number(String(s ?? "").replace(",", "."));
  return String(s ?? "").trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.min(10000, Math.round(n * 100) / 100);
};

function revalidate() {
  for (const p of ["/admin/menu", "/catering/menu", "/order", "/admin", "/catering"]) revalidatePath(p);
}

/** Adds (key = null) or edits a default extra. Applies to every week still on the default list, from this week on. */
export async function saveDefaultExtra(key: string | null, input: DefaultExtraInput): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  const names = { nameRo: name(input.nameRo), nameRu: name(input.nameRu), nameEn: name(input.nameEn) };
  if (!names.nameRo && !names.nameRu && !names.nameEn) return { ok: false, error: "nameRequired" };
  const list = await getDefaultExtras();
  const item = { ...names, price: price(input.price), variants: cleanVariants(input.variants) };
  if (key) {
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return { ok: false, error: "invalid" };
    list[i] = { key, ...item };
  } else {
    if (list.length >= 12) return { ok: false, error: "invalid" };
    list.push({ key: `x-${randomUUID().slice(0, 8)}`, ...item });
  }
  await saveDefaultExtras(list);
  await logActivity({ action: "menu.default_extras", actor: me, details: { change: key ? "edited" : "added", name: names.nameRo || names.nameRu || names.nameEn }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

export async function removeDefaultExtra(key: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  const list = await getDefaultExtras();
  const x = list.find((d) => d.key === key);
  if (!x) return { ok: false, error: "invalid" };
  await saveDefaultExtras(list.filter((d) => d.key !== key));
  await logActivity({ action: "menu.default_extras", actor: me, details: { change: "removed", name: x.nameRo || x.nameRu || x.nameEn }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}
