
import { useEffect, useState } from "react";
import { useStudents, useUpdateStudent } from "@/hooks/use-students";
import type { Student, Subject } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Save, AlertCircle } from "lucide-react";

type ScoreMode = "class" | "exam" | "all";

interface ScoreSheetProps {
  className: string;
  mode: ScoreMode;
}

function calculateGrade(score: number) {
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

function processSubject(subject: Subject): Subject {
  const finalScore = Math.round(
    subject.classScore + subject.examScore * 0.7
  );

  if (subject.classScore === 0 && subject.examScore === 0) {
    return {
      ...subject,
      finalScore: 0,
      grade: "—",
      remark: "—"
    };
  }

  const result = calculateGrade(finalScore);

  return {
    ...subject,
    finalScore,
    grade: result.grade,
    remark: result.remark
  };
}

export function ScoreSheet({ className, mode }: ScoreSheetProps) {
  const { data: students = [], isLoading, isError } = useStudents(className);
  const updateStudent = useUpdateStudent();

  const [drafts, setDrafts] = useState<Record<number, Subject[]>>({});

  useEffect(() => {
    setDrafts({});
  }, [className]);

  const getSubjects = (student: Student) =>
    drafts[student.id] ?? student.subjects;

  const changeScore = (
    student: Student,
    subjectIndex: number,
    field: "classScore" | "examScore",
    value: string
  ) => {
    const maximum = field === "classScore" ? 30 : 100;
    const parsed = value === "" ? 0 : Number(value);

    const safeValue = Number.isFinite(parsed)
      ? Math.min(maximum, Math.max(0, parsed))
      : 0;

    const subjects = getSubjects(student).map((subject, index) => {
      if (index !== subjectIndex) return subject;

      return processSubject({
        ...subject,
        [field]: safeValue
      });
    });

    setDrafts(previous => ({
      ...previous,
      [student.id]: subjects
    }));
  };

  const saveStudent = (student: Student) => {
    const subjects = getSubjects(student).map(processSubject);

    updateStudent.mutate({
      id: student.id,
      data: {
        name: student.name,
        className: student.className,
        subjects
      }
    }, {
      onSuccess: () => {
        setDrafts(previous => {
          const next = { ...previous };
          delete next[student.id];
          return next;
        });
      }
    });
  };

  if (isLoading) {
    return <div className="p-6 text-center">Loading class marksheet...</div>;
  }

  if (isError) {
    return (
      <div className="p-6 text-center text-destructive">
        <AlertCircle className="mx-auto mb-2" />
        Failed to load this class marksheet.
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center">
        <h3 className="font-semibold text-lg">No students registered</h3>
        <p className="text-sm text-muted-foreground mt-2">
          Add students to {className} before entering scores.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{className} Marksheet</h2>
        <p className="text-sm text-muted-foreground">
          {students.length} registered student(s). Enter scores and save each
          student's row.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="p-3 text-left sticky left-0 bg-muted z-10">
                Student
              </th>
              <th className="p-3 text-left">Subject</th>

              {mode !== "exam" && (
                <th className="p-3 text-center">Class /30</th>
              )}

              {mode !== "class" && (
                <th className="p-3 text-center">Exam /100</th>
              )}

              {mode === "all" && (
                <>
                  <th className="p-3 text-center">Final /100</th>
                  <th className="p-3 text-center">Grade</th>
                </>
              )}
            </tr>
          </thead>

          <tbody>
            {students.map(student => {
              const subjects = getSubjects(student);
              const hasChanges = Boolean(drafts[student.id]);

              return subjects.map((subject, index) => (
                <tr
                  key={`${student.id}-${subject.name}`}
                  className="border-t hover:bg-muted/20"
                >
                  {index === 0 && (
                    <td
                      rowSpan={subjects.length}
                      className="p-3 font-semibold align-top sticky left-0 bg-background border-r z-10"
                    >
                      <div className="min-w-[130px]">
                        {student.name}
                        <div className="mt-2">
                          <Button
                            size="sm"
                            className="h-8 gap-1"
                            disabled={
                              !hasChanges ||
                              updateStudent.isPending
                            }
                            onClick={() => saveStudent(student)}
                          >
                            {updateStudent.isPending ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Save className="w-3 h-3" />
                            )}
                            Save
                          </Button>
                        </div>
                      </div>
                    </td>
                  )}

                  <td className="p-3 whitespace-nowrap">
                    {subject.name}
                  </td>

                  {mode !== "exam" && (
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        className="w-20 mx-auto text-center"
                        value={subject.classScore === 0 ? "" : subject.classScore}
                        placeholder="0"
                        onChange={event =>
                          changeScore(
                            student,
                            index,
                            "classScore",
                            event.target.value
                          )
                        }
                      />
                    </td>
                  )}

                  {mode !== "class" && (
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        className="w-20 mx-auto text-center"
                        value={subject.examScore === 0 ? "" : subject.examScore}
                        placeholder="0"
                        onChange={event =>
                          changeScore(
                            student,
                            index,
                            "examScore",
                            event.target.value
                          )
                        }
                      />
                    </td>
                  )}

                  {mode === "all" && (
                    <>
                      <td className="p-3 text-center font-semibold">
                        {subject.grade === "—" ? "—" : subject.finalScore}
                      </td>
                      <td className="p-3 text-center">
                        {subject.grade}
                      </td>
                    </>
                  )}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">
        Scores are limited to 30 for class assessment and 100 for examinations.
        Changes are not saved until you tap Save for that student.
      </p>
    </div>
  );
}
