import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";

const CONS = "bcdfghjklmnprstvz";
const VOW = "aeiou";

/** Easy to read out and type on a phone, e.g. "Lumo-Taveri-48". */
export function generatePassword(): string {
  const syl = () => CONS[randomInt(CONS.length)] + VOW[randomInt(VOW.length)];
  const word = (n: number) => {
    const w = Array.from({ length: n }, syl).join("");
    return w.charAt(0).toUpperCase() + w.slice(1);
  };
  return `${word(2)}-${word(3)}-${randomInt(10, 100)}`;
}

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export { MIN_PASSWORD_LENGTH } from "./passwords-shared";
