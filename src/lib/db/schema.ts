import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  primaryKey,
  customType,
  index,
  doublePrecision,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType() {
    return "bytea";
  },
  fromDriver(value) {
    return Buffer.from(value);
  },
});

/** employee = orders lunch · accounting / admin = /admin pages (admin also manages staff accounts) · caterer = menu + order lists */
export type Role = "employee" | "accounting" | "admin" | "caterer";
/**
 * Option key. Built-in: "standard" | "obisnuit" | "dieta" | "post" (the paper form's columns);
 * options added for a specific week get keys like "x-3fa9c2d1".
 */
export type MealOption = string;
/** A day's main choice: a main option key, or "absent". */
export type Choice = string;

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    role: text("role").$type<Role>().notNull().default("employee"),
    department: text("department"),
    /** Free text set by accounting, e.g. the person's position ("Farmacist", "Șef depozit"). */
    label: text("label"),
    passwordHash: text("password_hash").notNull(),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    active: boolean("active").notNull().default(true),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    /** Allergies or diet notes for the kitchen ("fără nuci", "fără lactoză"). Shown to catering and accounting. */
    dietNote: text("diet_note"),
    dietRestrictions: text("diet_restrictions").array(),
    /** Whether this account orders lunch (off for shared accounts like "contabilitate"). */
    ordersMeals: boolean("orders_meals").notNull().default(true),
    /** Bumped on password change/reset to invalidate existing sessions. */
    tokenVersion: integer("token_version").notNull().default(0),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_username_idx").on(t.username)],
);

export const images = pgTable("images", {
  id: text("id").primaryKey(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Dish = { ro: string; ru: string; en?: string };

/** One choosable type of an extra, e.g. "Albă" for bread. */
export type OptionVariant = { key: string; nameRo: string | null; nameRu: string | null; nameEn: string | null };

/** One row per day × meal option: the dishes it contains, an optional note and photo. */
export const meals = pgTable(
  "meals",
  {
    id: serial("id").primaryKey(),
    date: date("date", { mode: "string" }).notNull(),
    option: text("option").$type<MealOption>().notNull(),
    dishes: jsonb("dishes").$type<Dish[]>().notNull().default([]),
    noteRo: text("note_ro"),
    noteRu: text("note_ru"),
    noteEn: text("note_en"),
    imageId: text("image_id").references(() => images.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("meals_date_option_idx").on(t.date, t.option)],
);

/** Per-week overrides, e.g. reopening the deadline for a week. */
export const weeks = pgTable("weeks", {
  weekStart: date("week_start", { mode: "string" }).primaryKey(),
  /** Local Chișinău time "YYYY-MM-DDTHH:MM"; overrides the default deadline when set. */
  deadline: text("deadline"),
});

/** Days with no catering (public holidays, company days off). */
export const closedDays = pgTable("closed_days", {
  date: date("date", { mode: "string" }).primaryKey(),
  label: text("label").notNull().default(""),
});

/** A missing row for a day means: not filled in → no meal (treated as absent). */
export const orders = pgTable(
  "orders",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    date: date("date", { mode: "string" }).notNull(),
    choice: text("choice").$type<Choice>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when someone other than the employee (accounting) changed it. */
    updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] }), index("orders_date_idx").on(t.date)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/** Who did what, when, from where. Kept for one year. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: serial("id").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** null = not signed in (e.g. a failed login) or the command line. */
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** Snapshot so the entry stays readable if the person is renamed. */
    actorName: text("actor_name"),
    action: text("action").notNull(),
    targetUserId: integer("target_user_id").references(() => users.id, { onDelete: "set null" }),
    targetName: text("target_name"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    ip: text("ip"),
  },
  (t) => [index("activity_log_at_idx").on(t.at), index("activity_log_action_idx").on(t.action)],
);

/** Failed sign-ins per network address + username, for escalating lockouts. */
export const loginAttempts = pgTable("login_attempts", {
  /** "<ip>|<username>" */
  key: text("key").primaryKey(),
  /** Failed tries since the last lock (or since the start). */
  failures: integer("failures").notNull().default(0),
  /** How many locks have been applied so far; picks the next lock length. */
  level: integer("level").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The meal options offered in a given week. No rows for a week = the four defaults.
 * kind "main": people pick one per day · kind "extra": optional add-on (e.g. dessert) on top of lunch.
 * Names are optional overrides; built-in options fall back to their standard translated names.
 */
export const weekOptions = pgTable(
  "week_options",
  {
    weekStart: date("week_start", { mode: "string" }).notNull(),
    key: text("key").notNull(),
    kind: text("kind").$type<"main" | "extra">().notNull().default("main"),
    nameRo: text("name_ro"),
    nameRu: text("name_ru"),
    nameEn: text("name_en"),
    position: integer("position").notNull().default(0),
    /** MDL, for reports. Built-in options without a price use the prices from Settings. */
    price: doublePrecision("price"),
    /** Extras only: types to choose from, e.g. bread → white / wholegrain / black. */
    variants: jsonb("variants").$type<OptionVariant[]>(),
    /** Monday = 0. Null means offered every workday, including existing options. */
    weekdays: integer("weekdays").array(),
    accent: text("accent"),
  },
  (t) => [primaryKey({ columns: [t.weekStart, t.key] })],
);

/** Extras (kind "extra" options) someone opted into for a day. */
export const orderExtras = pgTable(
  "order_extras",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    date: date("date", { mode: "string" }).notNull(),
    optionKey: text("option_key").notNull(),
    /** The chosen type when the extra has types (a key from week_options.variants). */
    variant: text("variant"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date, t.optionKey] }), index("order_extras_date_idx").on(t.date)],
);

/** Browsers/phones that agreed to receive lunch reminders. One row per device. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Language of the reminder text (the device's language at sign-up). */
    lang: text("lang").notNull().default("ro"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/** Meals for people without an account (visitors, trainees, a training day). Counted in the totals. */
export const guestMeals = pgTable(
  "guest_meals",
  {
    id: serial("id").primaryKey(),
    date: date("date", { mode: "string" }).notNull(),
    /** Who it is for, e.g. "Vizită Pfizer" or "Ion Popescu (stagiar)". */
    name: text("name").notNull(),
    /** A main option key of that week. */
    choice: text("choice").notNull(),
    quantity: integer("quantity").notNull().default(1),
    note: text("note"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("guest_meals_date_idx").on(t.date)],
);

export type TemplateOption = {
  key: string;
  kind: "main" | "extra";
  nameRo: string | null;
  nameRu: string | null;
  nameEn: string | null;
  price: number | null;
  variants?: OptionVariant[] | null;
  weekdays?: number[] | null;
  accent?: string | null;
};
export type TemplateMeal = { weekday: number; option: string; dishes: Dish[]; noteRo: string | null; noteRu: string | null; noteEn?: string | null; imageId: string | null };
export type TemplateData = {
  /** The week's options when it had its own; null = the four defaults. */
  options: TemplateOption[] | null;
  meals: TemplateMeal[];
};

/** A saved week menu (dishes, notes, photos, options) that can be applied to another week. */
export const menuTemplates = pgTable("menu_templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  data: jsonb("data").$type<TemplateData>().notNull(),
  createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
