CREATE TABLE "order_extras" (
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	"option_key" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" integer,
	CONSTRAINT "order_extras_user_id_date_option_key_pk" PRIMARY KEY("user_id","date","option_key")
);
--> statement-breakpoint
CREATE TABLE "week_options" (
	"week_start" date NOT NULL,
	"key" text NOT NULL,
	"kind" text DEFAULT 'main' NOT NULL,
	"name_ro" text,
	"name_ru" text,
	"name_en" text,
	"position" integer DEFAULT 0 NOT NULL,
	"price" double precision,
	CONSTRAINT "week_options_week_start_key_pk" PRIMARY KEY("week_start","key")
);
--> statement-breakpoint
ALTER TABLE "order_extras" ADD CONSTRAINT "order_extras_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_extras" ADD CONSTRAINT "order_extras_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_extras_date_idx" ON "order_extras" USING btree ("date");