import { pgTable, text, serial, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  class: text("class").notNull().default('Basic 7'),
  photo: text("photo"), // Base64
  subjects: text("subjects").notNull().default('[]'),
  totalScore: integer("total_score").notNull().default(0),
  averageScore: text("average_score").notNull().default('0'),
  grade: text("grade").notNull().default(''),
  remark: text("remark").notNull().default(''),
});

export const schoolSettings = pgTable("school_settings", {
  id: serial("id").primaryKey(),
  schoolName: text("school_name").notNull().default(''),
  logo: text("logo"), // Base64 or URL
  term: text("term").notNull().default('Term 1'),
  academicYear: text("academic_year").notNull().default(''),
  passMark: integer("pass_mark").notNull().default(50),
  reopeningDate: text("reopening_date").notNull().default(''),
  vacationDate: text("vacation_date").notNull().default(''),
});

export const insertSchoolSettingsSchema = createInsertSchema(schoolSettings).omit({ id: true });
export type SchoolSettings = typeof schoolSettings.$inferSelect;
export type InsertSchoolSettings = z.infer<typeof insertSchoolSettingsSchema>;

export const insertStudentSchema = createInsertSchema(students).omit({
  id: true,
  grade: true,
  remark: true,
  totalScore: true,
  averageScore: true,
}).extend({
  name: z.string().min(1, "Name is required"),
  class: z.string().min(1, "Class is required"),
  photo: z.string().optional(),
  subjects: z.array(z.object({
    name: z.string(),
    classScore: z.number().min(0).max(100),
    examScore: z.number().min(0).max(100),
    finalScore: z.number(),
    grade: z.string(),
    remark: z.string(),
  }))
});

export type Subject = {
  name: string;
  classScore: number;
  examScore: number;
  finalScore: number;
  grade: string;
  remark: string;
};

export type InsertStudent = z.infer<typeof insertStudentSchema>;
export type Student = Omit<typeof students.$inferSelect, 'subjects'> & { subjects: Subject[] };

export type CreateStudentRequest = InsertStudent;
export type StudentResponse = Student;
export type StudentsListResponse = Student[];
