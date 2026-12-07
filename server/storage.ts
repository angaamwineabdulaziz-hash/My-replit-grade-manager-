
import { db } from "./db";

import {
  students,
  schoolSettings,
  type InsertStudent,
  type Student,
  type Subject,
  type SchoolSettings,
  type InsertSchoolSettings
} from "@shared/schema";

import { eq } from "drizzle-orm";

export interface IStorage {
  getStudents(): Promise<Student[]>;
  getStudentsByClass(className: string): Promise<Student[]>;
  createStudent(student: InsertStudent): Promise<Student>;
  deleteStudent(id: number): Promise<void>;
  updateStudent(id: number, student: InsertStudent): Promise<Student>;
  getSchoolSettings(): Promise<SchoolSettings | undefined>;
  updateSchoolSettings(settings: InsertSchoolSettings): Promise<SchoolSettings>;
}

export class DatabaseStorage implements IStorage {

  private calculateResults(subjects: Subject[]) {
    const validSubjects = subjects.filter(
      s => s.grade !== "—"
    );

    const totalScore = validSubjects.reduce(
      (acc, s) => acc + s.finalScore,
      0
    );

    const averageScore =
      validSubjects.length > 0
        ? (totalScore / validSubjects.length).toFixed(2)
        : "0.00";

    return { totalScore, averageScore };
  }

  private formatStudent(student: any): Student {
    return {
      ...student,
      subjects: JSON.parse(student.subjects) as Subject[]
    };
  }

  async getStudents(): Promise<Student[]> {
    const results = await db.select().from(students);
    return results.map(s => this.formatStudent(s));
  }

  async getStudentsByClass(className: string): Promise<Student[]> {
    const results = await db.select()
      .from(students)
      .where(eq(students.className, className));

    return results.map(s => this.formatStudent(s));
  }

  async createStudent(student: InsertStudent): Promise<Student> {
    const { totalScore, averageScore } =
      this.calculateResults(student.subjects);

    const [created] = await db.insert(students)
      .values({
        name: student.name,
        className: student.className ?? null,
        subjects: JSON.stringify(student.subjects),
        totalScore,
        averageScore,
        grade: "",
        remark: ""
      })
      .returning();

    return this.formatStudent(created);
  }

  async deleteStudent(id: number): Promise<void> {
    await db.delete(students)
      .where(eq(students.id, id));
  }

  async updateStudent(
    id: number,
    student: InsertStudent
  ): Promise<Student> {
    const { totalScore, averageScore } =
      this.calculateResults(student.subjects);

    const [updated] = await db.update(students)
      .set({
        name: student.name,
        className: student.className ?? null,
        subjects: JSON.stringify(student.subjects),
        totalScore,
        averageScore
      })
      .where(eq(students.id, id))
      .returning();

    if (!updated) {
      throw new Error("Student not found");
    }

    return this.formatStudent(updated);
  }

  async getSchoolSettings(): Promise<SchoolSettings | undefined> {
    const [settings] = await db.select()
      .from(schoolSettings)
      .limit(1);

    return settings;
  }

  async updateSchoolSettings(
    settings: InsertSchoolSettings
  ): Promise<SchoolSettings> {
    const existing = await this.getSchoolSettings();

    if (existing) {
      const [updated] = await db.update(schoolSettings)
        .set(settings)
        .where(eq(schoolSettings.id, existing.id))
        .returning();

      return updated;
    }

    const [created] = await db.insert(schoolSettings)
      .values(settings)
      .returning();

    return created;
  }
}

export const storage = new DatabaseStorage();
