
import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

const validClasses = ["Basic 7", "Basic 8", "Basic 9"];

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // GET ALL STUDENTS
  app.get(api.students.list.path, async (_req, res) => {
    try {
      const students = await storage.getStudents();
      res.json(students);
    } catch (err) {
      console.error("Student registry error:", err);
      res.status(500).json({
        message: "Unable to retrieve students"
      });
    }
  });

  // GET STUDENTS BY CLASS
  app.get(api.students.byClass.path, async (req, res) => {
    try {
      const className = req.params.className;

      if (!validClasses.includes(className)) {
        return res.status(400).json({
          message: "Invalid class selected"
        });
      }

      const students = await storage.getStudentsByClass(className);
      res.json(students);
    } catch (err) {
      console.error("Class student retrieval error:", err);
      res.status(500).json({
        message: "Unable to retrieve students for this class"
      });
    }
  });

  // CREATE STUDENT
  app.post(api.students.create.path, async (req, res) => {
    try {
      const input = api.students.create.input.parse(req.body);

      if (!input.className || !validClasses.includes(input.className)) {
        return res.status(400).json({
          message: "Please select a valid class"
        });
      }

      const student = await storage.createStudent(input);
      res.status(201).json(student);
    } catch (err) {
      console.error("Student creation error:", err);

      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join(".")
        });
      }

      res.status(500).json({
        message: "Unable to create student"
      });
    }
  });

  // DELETE STUDENT
  app.delete(api.students.delete.path, async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({
          message: "Invalid student ID"
        });
      }

      await storage.deleteStudent(id);
      res.status(204).send();
    } catch (err) {
      console.error("Student deletion error:", err);
      res.status(500).json({
        message: "Unable to delete student"
      });
    }
  });

  // UPDATE STUDENT
  app.patch(api.students.update.path, async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({
          message: "Invalid student ID"
        });
      }

      const input = api.students.update.input.parse(req.body);

      if (!input.className || !validClasses.includes(input.className)) {
        return res.status(400).json({
          message: "Please select a valid class"
        });
      }

      const student = await storage.updateStudent(id, input);
      res.json(student);
    } catch (err) {
      console.error("Student update error:", err);

      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join(".")
        });
      }

      res.status(500).json({
        message: "Unable to update student"
      });
    }
  });

  // GET SCHOOL SETTINGS
  app.get(api.settings.get.path, async (_req, res) => {
    try {
      const settings = await storage.getSchoolSettings();
      res.json(settings || null);
    } catch (err) {
      console.error("Settings retrieval error:", err);
      res.status(500).json({
        message: "Unable to retrieve school settings"
      });
    }
  });

  // UPDATE SCHOOL SETTINGS
  app.post(api.settings.update.path, async (req, res) => {
    try {
      const input = api.settings.update.input.parse(req.body);
      const settings = await storage.updateSchoolSettings(input);
      res.json(settings);
    } catch (err) {
      console.error("Settings update error:", err);

      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join(".")
        });
      }

      res.status(500).json({
        message: "Unable to update school settings"
      });
    }
  });

  return httpServer;
}
