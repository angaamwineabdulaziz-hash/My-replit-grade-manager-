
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
  createStudent(student: InsertStudent): Promise<Student>;
  deleteStudent(id: number): Promise<void>;
  updateStudent(id: number, student: InsertStudent): Promise<Student>;
  getSchoolSettings(): Promise<SchoolSettings | undefined>;
  updateSchoolSettings(settings: InsertSchoolSettings): Promise<SchoolSettings>;
}

export class DatabaseStorage implements IStorage {

  async getStudents(): Promise<Student[]> {
    const results = await db.select().from(students);

    return results.map(s => ({
      ...s,
      subjects: JSON.parse(s.subjects) as Subject[]
    }));
  }

  async createStudent(student: InsertStudent): Promise<Student> {
    const validSubjects = student.subjects.filter(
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

    const [created] = await db.insert(students)
      .values({
        name: student.name,
        subjects: JSON.stringify(student.subjects),
        totalScore,
        averageScore,
        grade: "",
        remark: ""
      })
      .returning();

    return {
      ...created,
      subjects: JSON.parse(created.subjects) as Subject[]
    };
  }

  async deleteStudent(id: number): Promise<void> {
    await db.delete(students)
      .where(eq(students.id, id));
  }

  async updateStudent(
    id: number,
    student: InsertStudent
  ): Promise<Student> {
    const validSubjects = student.subjects.filter(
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

    const [updated] = await db.update(students)
      .set({
        name: student.name,
        subjects: JSON.stringify(student.subjects),
        totalScore,
        averageScore
      })
      .where(eq(students.id, id))
      .returning();

    if (!updated) {
      throw new Error("Student not found");
    }

    return {
      ...updated,
      subjects: JSON.parse(updated.subjects) as Subject[]
    };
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
