import { pgTable, serial, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const vacancyCacheTable = pgTable("vacancy_cache", {
  id: serial("id").primaryKey(),
  channelId: text("channel_id").notNull(),
  messageId: integer("message_id").notNull(),
  text: text("text").notNull(),
  textHash: text("text_hash").notNull().unique(),
  postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
  isActive: boolean("is_active").notNull().default(true),
});

export const insertVacancySchema = createInsertSchema(vacancyCacheTable).omit({ id: true, postedAt: true });
export type InsertVacancy = z.infer<typeof insertVacancySchema>;
export type Vacancy = typeof vacancyCacheTable.$inferSelect;
