import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertStudentSchema, type Student } from "@shared/schema";
import type { StudentInput } from "@shared/routes";
import { useCreateStudent, useUpdateStudent } from "@/hooks/use-students";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GraduationCap, Plus, Loader2, BookOpen, X } from "lucide-react";
import { useEffect } from "react";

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

function calculateGradeAndRemark(score: number) {
  if (score >= 80) return { grade: "1", remark: "Highly Proficient" };
  if (score >= 70) return { grade: "2", remark: "Proficient" };
  if (score >= 60) return { grade: "3", remark: "Approaching Proficiency" };
  if (score >= 50) return { grade: "4", remark: "Highly Developing" };
  if (score >= 45) return { grade: "5", remark: "Developing" };
  if (score >= 40) return { grade: "6", remark: "Emerging" };
  if (score >= 35) return { grade: "7", remark: "Emerging" };
  if (score >= 30) return { grade: "8", remark: "Needs Improvement" };
  return { grade: "9", remark: "Needs Improvement" };
}

interface StudentFormProps {
  editingStudent?: Student | null;
  onCancelEdit?: () => void;
}

export function StudentForm({ editingStudent, onCancelEdit }: StudentFormProps) {
  const createStudent = useCreateStudent();
  const updateStudent = useUpdateStudent();
  
  const form = useForm<StudentInput>({
    resolver: zodResolver(insertStudentSchema),
    defaultValues: {
      name: "",
      subjects: PREDEFINED_SUBJECTS.map(name => ({
        name,
        classScore: 0,
        examScore: 0,
        finalScore: 0,
        grade: "9",
        remark: "Needs Improvement"
      })),
    },
  });

  useEffect(() => {
    if (editingStudent) {
      form.reset({
        name: editingStudent.name,
        subjects: editingStudent.subjects
      });
    } else {
      form.reset({
        name: "",
        subjects: PREDEFINED_SUBJECTS.map(name => ({
          name,
          classScore: 0,
          examScore: 0,
          finalScore: 0,
          grade: "9",
          remark: "Needs Improvement"
        })),
      });
    }
  }, [editingStudent, form]);

  const { fields } = useFieldArray({
    control: form.control,
    name: "subjects"
  });

  const onSubmit = (data: StudentInput) => {
    // Re-calculate all scores before submitting
    const processedSubjects = data.subjects.map(s => {
      // Check if scores are empty (using 0 as proxy for empty if not explicitly touched, 
      // but better to check if both are 0 or empty string if we can)
      // Since they are numbers in the schema, we treat 0/0 as potential blank 
      // but wait, 0 is a valid score. 
      // The user said "If both class score and exam score are empty".
      // In the form, empty fields currently become 0 because of Number(e.target.value).
      
      const isBlank = (s.classScore === 0 && s.examScore === 0);
      
      if (isBlank) {
        return { ...s, finalScore: 0, grade: "—", remark: "—" };
      }

      const finalScore = Math.round((s.classScore * 0.3) + (s.examScore * 0.7));
      const { grade, remark } = calculateGradeAndRemark(finalScore);
      return { ...s, finalScore, grade, remark };
    });

    const payload = { ...data, subjects: processedSubjects };

    if (editingStudent) {
      updateStudent.mutate({ id: editingStudent.id, data: payload }, {
        onSuccess: () => {
          form.reset();
          onCancelEdit?.();
        }
      });
    } else {
      createStudent.mutate(payload, {
        onSuccess: () => {
          form.reset();
          document.getElementById("student-name")?.focus();
        }
      });
    }
  };

  return (
    <Card className="glass-card border-none sm:border-solid relative">
      {editingStudent && (
        <Button 
          variant="ghost" 
          size="icon" 
          className="absolute right-4 top-4 rounded-full"
          onClick={onCancelEdit}
        >
          <X className="w-4 h-4" />
        </Button>
      )}
      <CardHeader className="pb-6">
        <div className="w-10 h-10 rounded-xl bg-primary/5 dark:bg-primary/10 flex items-center justify-center mb-4">
          <GraduationCap className="w-5 h-5 text-primary" />
        </div>
        <CardTitle className="text-2xl">
          {editingStudent ? `Edit ${editingStudent.name}` : "Add Student Records"}
        </CardTitle>
        <CardDescription>
          Enter scores for all 10 subjects. Positioning is calculated automatically after entry.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
                    Student Full Name
                  </FormLabel>
                  <FormControl>
                    <Input 
                      id="student-name"
                      placeholder="e.g. John Mensah" 
                      className="h-11 rounded-xl bg-muted/30 border-transparent hover:border-border focus:bg-background transition-colors"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b">
                <BookOpen className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm uppercase tracking-wider">Subject Scores</h3>
              </div>
              
              <div className="grid gap-6">
                {fields.map((field, index) => (
                  <div key={field.id} className="p-4 rounded-xl bg-muted/20 border border-border/50">
                    <div className="flex justify-between items-center mb-3">
                      <FormLabel className="text-sm font-bold text-foreground m-0">
                        {PREDEFINED_SUBJECTS[index]}
                      </FormLabel>
                      <div className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                        Final: {(form.watch(`subjects.${index}.classScore`) === 0 && form.watch(`subjects.${index}.examScore`) === 0) ? "—" : Math.round((form.watch(`subjects.${index}.classScore`) * 0.3) + (form.watch(`subjects.${index}.examScore`) * 0.7))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name={`subjects.${index}.classScore`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase text-muted-foreground">Class (30%)</FormLabel>
                            <FormControl>
                              <Input 
                                type="number"
                                min="0"
                                max="100"
                                className="h-9 rounded-lg"
                                {...field}
                                onChange={e => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`subjects.${index}.examScore`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase text-muted-foreground">Exam (70%)</FormLabel>
                            <FormControl>
                              <Input 
                                type="number"
                                min="0"
                                max="100"
                                className="h-9 rounded-lg"
                                {...field}
                                onChange={e => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-4">
              {editingStudent && (
                <Button 
                  type="button" 
                  variant="outline"
                  className="flex-1 h-12 rounded-xl font-bold"
                  onClick={onCancelEdit}
                >
                  Cancel
                </Button>
              )}
              <Button 
                type="submit" 
                className="flex-[2] h-12 rounded-xl font-bold shadow-lg shadow-primary/20"
                disabled={createStudent.isPending || updateStudent.isPending}
              >
                {createStudent.isPending || updateStudent.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  editingStudent ? "Update Student" : "Submit All Scores"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
