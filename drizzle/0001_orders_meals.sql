ALTER TABLE "users" ADD COLUMN "orders_meals" boolean DEFAULT true NOT NULL;--> statement-breakpoint
UPDATE "users" SET "orders_meals" = false WHERE "role" = 'caterer' OR "username" IN ('contabilitate', 'catering');
