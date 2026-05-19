import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const botAdminsTable = pgTable("bot_admins", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  username: text("username"),
  firstName: text("first_name"),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBotAdminSchema = createInsertSchema(botAdminsTable).omit({ id: true, addedAt: true });
export type InsertBotAdmin = z.infer<typeof insertBotAdminSchema>;
export type BotAdmin = typeof botAdminsTable.$inferSelect;
