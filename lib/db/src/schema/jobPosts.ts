import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const jobPostsTable = pgTable("job_posts", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  userUsername: text("user_username"),
  phone: text("phone").notNull(),
  jobType: text("job_type").notNull(),
  district: text("district").notNull(),
  employerName: text("employer_name").notNull(),
  paymentScreenshotFileId: text("payment_screenshot_file_id"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertJobPostSchema = createInsertSchema(jobPostsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  status: true,
});
export type InsertJobPost = z.infer<typeof insertJobPostSchema>;
export type JobPost = typeof jobPostsTable.$inferSelect;
