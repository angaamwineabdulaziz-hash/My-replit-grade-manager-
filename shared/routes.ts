
import { z } from "zod";
import {
  insertStudentSchema,
  students,
  insertSchoolSettingsSchema,
  schoolSettings
} from "./schema";

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  students: {
    list: {
      method: "GET" as const,
      path: "/api/students" as const,
      responses: {
        200: z.array(z.custom<typeof students.$inferSelect>()),
      },
    },

    byClass: {
      method: "GET" as const,
      path: "/api/students/class/:className" as const,
      responses: {
        200: z.array(z.custom<typeof students.$inferSelect>()),
      },
    },

    create: {
      method: "POST" as const,
      path: "/api/students" as const,
      input: insertStudentSchema,
      responses: {
        201: z.custom<typeof students.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },

    delete: {
      method: "DELETE" as const,
      path: "/api/students/:id" as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },

    update: {
      method: "PATCH" as const,
      path: "/api/students/:id" as const,
      input: insertStudentSchema,
      responses: {
        200: z.custom<typeof students.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
  },

  settings: {
    get: {
      method: "GET" as const,
      path: "/api/settings" as const,
      responses: {
        200: insertSchoolSettingsSchema
          .extend({ id: z.number() })
          .optional(),
      },
    },

    update: {
      method: "POST" as const,
      path: "/api/settings" as const,
      input: insertSchoolSettingsSchema,
      responses: {
        200: insertSchoolSettingsSchema.extend({ id: z.number() }),
      },
    },
  },
};

export function buildUrl(
  path: string,
  params?: Record<string, string | number>
): string {
  let url = path;

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, encodeURIComponent(String(value)));
      }
    });
  }

  return url;
}

export type StudentInput = z.infer<typeof api.students.create.input>;
export type StudentResponse = z.infer<
  typeof api.students.create.responses[201]
>;
export type StudentsListResponse = z.infer<
  typeof api.students.list.responses[200]
>;
