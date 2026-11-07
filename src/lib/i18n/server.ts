import "server-only";
import { cookies } from "next/headers";
import { isLang, makeT, type Lang } from ".";

export const LANG_COOKIE = "lang";

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(v) ? v : "ro";
}

export async function getT() {
  const lang = await getLang();
  return { lang, t: makeT(lang) };
}
