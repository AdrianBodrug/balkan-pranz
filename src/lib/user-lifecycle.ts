import { and, eq, isNull, notExists } from "drizzle-orm";
import { db, schema } from "./db";

export function unusedProfile() {
  return and(
    isNull(schema.users.lastLoginAt),
    notExists(db.select({ id: schema.orders.userId }).from(schema.orders)
      .where(eq(schema.orders.userId, schema.users.id))),
    notExists(db.select({ id: schema.orderExtras.userId }).from(schema.orderExtras)
      .where(eq(schema.orderExtras.userId, schema.users.id))),
  )!;
}
