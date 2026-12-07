
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertStudentSchema } from "@shared/schema";
import type { StudentInput } from "@shared/routes";
import { useCreateStudent } from "@/hooks/use-students";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from "@/components/ui/form";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";

import { GraduationCap, Loader2, UserPlus } from "lucide-react";

const PREDEFINED_SUBJECTS = [
  "English Language",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "ICT",
  "RME",
  "French",
  "Creative Arts & Design",
  "Career Technology",
  "Arabic"
];

interface StudentFormProps {
  className: string;
}

export function StudentForm({ className }: StudentFormProps) {
  const createStudent = useCreateStudent();

  const form = useForm<StudentInput>({
    resolver: zodResolver(insertStudentSchema),
    defaultValues: {
      name: "",
      className,
      subjects: PREDEFINED_SUBJECTS.map(name => ({
        name,
        classScore: 0,
        examScore: 0,
        finalScore: 0,
        grade: "—",
        remark: "—"
      }))
    }
  });

  const onSubmit = (data: StudentInput) => {
    createStudent.mutate(
      {
        ...data,
        name: data.name.trim(),
        className,
        subjects: PREDEFINED_SUBJECTS.map(name => ({
          name,
          classScore: 0,
          examScore: 0,
          finalScore: 0,
          grade: "—",
          remark: "—"
        }))
      },
      {
        onSuccess: () => {
          form.reset({
            name: "",
            className,
            subjects: PREDEFINED_SUBJECTS.map(name => ({
              name,
              classScore: 0,
              examScore: 0,
              finalScore: 0,
              grade: "—",
              remark: "—"
            }))
          });

          document.getElementById("student-name")?.focus();
        }
      }
    );
  };

  return (
    <Card className="glass-card border-none sm:border-solid">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-primary" />
          </div>

          <div>
            <CardTitle className="text-xl">
              Register Student
            </CardTitle>
            <CardDescription>
              Add a student to {className}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Student Full Name</FormLabel>
                  <FormControl>
                    <Input
                      id="student-name"
                      placeholder="e.g. John Mensah"
                      className="h-12"
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
              Class: <strong className="text-foreground">{className}</strong>
              <br />
              Ten subjects will be added automatically. You can enter their
              scores later in the class marksheet.
            </div>

            <Button
              type="submit"
              className="w-full h-11 gap-2"
              disabled={
                createStudent.isPending ||
                !form.watch("name")?.trim()
              }
            >
              {createStudent.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}

              Add Student
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
es"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
