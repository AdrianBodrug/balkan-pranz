/** Meals for people without an account. Plain module so scripts can use it too. */
import { and, asc, gte, lte } from "drizzle-orm";
import { db, schema } from "./db";

export type GuestMeal = { id: number; date: string; name: string; choice: string; quantity: number; note: string | null };

export async function getGuestMeals(from: string, to: string): Promise<GuestMeal[]> {
  return db
    .select({
      id: schema.guestMeals.id,
      date: schema.guestMeals.date,
      name: schema.guestMeals.name,
      choice: schema.guestMeals.choice,
      quantity: schema.guestMeals.quantity,
      note: schema.guestMeals.note,
    })
    .from(schema.guestMeals)
    .where(and(gte(schema.guestMeals.date, from), lte(schema.guestMeals.date, to)))
    .orderBy(asc(schema.guestMeals.date), asc(schema.guestMeals.id));
}
