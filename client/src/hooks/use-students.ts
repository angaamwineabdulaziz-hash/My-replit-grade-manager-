
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type StudentInput } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import type { SchoolSettings, InsertSchoolSettings } from "@shared/schema";

export function useStudents(className?: string) {
  const path = className
    ? api.students.byClass.path.replace(
        ":className",
        encodeURIComponent(className)
      )
    : api.students.list.path;

  const queryKey = className
    ? [api.students.byClass.path, className]
    : [api.students.list.path];

  return useQuery({
    queryKey,
    queryFn: async () => {
      const res = await fetch(path, { credentials: "include" });

      if (!res.ok) {
        throw new Error("Failed to fetch students");
      }

      return await res.json();
    },
  });
}

function invalidateStudentQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({
    queryKey: [api.students.list.path],
  });

  queryClient.invalidateQueries({
    queryKey: [api.students.byClass.path],
  });
}

export function useCreateStudent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: StudentInput) => {
      const res = await fetch(api.students.create.path, {
        method: api.students.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Failed to create student");
      }

      return await res.json();
    },

    onSuccess: (data: any) => {
      invalidateStudentQueries(queryClient);

      toast({
        title: "Student Added",
        description: `${data.name} has been added.`,
      });
    },

    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useDeleteStudent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = api.students.delete.path.replace(":id", id.toString());

      const res = await fetch(url, {
        method: api.students.delete.method,
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to delete student");
      }
    },

    onSuccess: () => {
      invalidateStudentQueries(queryClient);

      toast({
        title: "Student Removed",
        description: "The student record has been deleted.",
      });
    },

    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useUpdateStudent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: StudentInput;
    }) => {
      const url = api.students.update.path.replace(":id", id.toString());

      const res = await fetch(url, {
        method: api.students.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Failed to update student");
      }

      return await res.json();
    },

    onSuccess: (data: any) => {
      invalidateStudentQueries(queryClient);

      toast({
        title: "Student Updated",
        description: `${data.name}'s records have been updated.`,
      });
    },

    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useSchoolSettings() {
  return useQuery<SchoolSettings | null>({
    queryKey: [api.settings.get.path],

    queryFn: async () => {
      const res = await fetch(api.settings.get.path, {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to fetch settings");
      }

      return await res.json();
    },
  });
}

export function useUpdateSchoolSettings() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (settings: InsertSchoolSettings) => {
      const res = await fetch(api.settings.update.path, {
        method: api.settings.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to update settings");
      }

      return await res.json();
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [api.settings.get.path],
      });

      toast({
        title: "Settings updated",
        description: "School information saved successfully",
      });
    },
  });
}
