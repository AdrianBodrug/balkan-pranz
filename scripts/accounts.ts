import type { Role } from "../src/lib/db/schema";
import { makeUsername } from "../src/lib/usernames";
import { EMPLOYEES, ROLE_ACCOUNTS } from "./data";

export type InitialAccount = { username: string; first: string; last: string; role: Role; ordersMeals: boolean };

/** Everyone from the paper forms plus the shared role accounts. */
export function initialAccounts(): InitialAccount[] {
  return [
    ...EMPLOYEES.map((e) => ({
      username: makeUsername(e.first, e.last),
      first: e.first,
      last: e.last,
      role: "employee" as const,
      ordersMeals: true,
    })),
    ...ROLE_ACCOUNTS.map((a) => ({ ...a, ordersMeals: false })),
  ];
}
