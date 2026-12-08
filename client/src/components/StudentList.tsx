import {
  useStudents,
  useDeleteStudent,
  useSchoolSettings,
} from "@/hooks/use-students";

import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  Trash2,
  Users,
  AlertCircle,
  FileDown,
  Loader2,
  Save,
  Table as TableIcon,
  ListOrdered,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table as DocxTable,
  TableRow as DocxTableRow,
  TableCell as DocxTableCell,
  AlignmentType,
  WidthType,
  BorderStyle,
  ShadingType,
} from "docx";

import { saveAs } from "file-saver";
import { useEffect, useMemo, useState } from "react";

interface StudentListProps {
  className: string;
  onSaveStudentScores?: (payload: {
    studentId: number;
    subjects: SubjectRecord[];
    totalScore: number;
    averageScore: number;
  }) => Promise<void> | void;
}

type SubjectRecord = {
  name: string;
  classScore: number;
  examScore: number;
  finalScore: number;
  grade: string;
  remark: string;
};

type StudentRecord = {
  id: number;
  name: string;
  className?: string | null;
  totalScore: number;
  averageScore: string | number;
  subjects?: SubjectRecord[] | null;
};

const DEFAULT_CLASS_SUBJECTS: Record<string, string[]> = {
  "Basic 7": [
    "English Language",
    "Mathematics",
    "Integrated Science",
    "Social Studies",
    "Computing",
    "Career Technology",
    "RME",
    "Ghanaian Language",
    "Creative Arts & Design",
  ],
  "Basic 8": [
    "English Language",
    "Mathematics",
    "Integrated Science",
    "Social Studies",
    "Computing",
    "Career Technology",
    "RME",
    "Ghanaian Language",
    "Creative Arts & Design",
  ],
  "Basic 9": [
    "English Language",
    "Mathematics",
    "Integrated Science",
    "Social Studies",
    "Computing",
    "Career Technology",
    "RME",
    "Ghanaian Language",
    "Creative Arts & Design",
  ],
};

const CORE_SUBJECTS = new Set([
  "english language",
  "mathematics",
  "integrated science",
  "social studies",
]);

function toSafeNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getGradeAndRemark(finalScore: number): {
  grade: string;
  remark: string;
} {
  if (finalScore >= 80) return { grade: "1", remark: "Highest" };
  if (finalScore >= 70) return { grade: "2", remark: "Higher" };
  if (finalScore >= 65) return { grade: "3", remark: "High" };
  if (finalScore >= 60) return { grade: "4", remark: "High Average" };
  if (finalScore >= 55) return { grade: "5", remark: "Average" };
  if (finalScore >= 50) return { grade: "6", remark: "Low Average" };
  if (finalScore >= 40) return { grade: "7", remark: "Low" };
  if (finalScore >= 35) return { grade: "8", remark: "Lower" };
  return { grade: "9", remark: "Lowest" };
}

function computeSubject(
  name: string,
  classScoreRaw: number,
  examScoreRaw: number,
): SubjectRecord {
  const classScore = Math.max(0, Math.min(30, toSafeNumber(classScoreRaw)));
  const examScore = Math.max(0, Math.min(70, toSafeNumber(examScoreRaw)));
  const finalScore = Math.round((classScore + examScore) * 10) / 10;
  const { grade, remark } = getGradeAndRemark(finalScore);

  return {
    name,
    classScore,
    examScore,
    finalScore,
    grade,
    remark,
  };
}

function normalizeStudentSubjects(
  student: StudentRecord,
  classSubjects: string[],
): SubjectRecord[] {
  const existingMap = new Map<string, SubjectRecord>();

  for (const subj of student.subjects || []) {
    existingMap.set(subj.name.trim().toLowerCase(), subj);
  }

  return classSubjects.map((subjectName) => {
    const found = existingMap.get(subjectName.trim().toLowerCase());
    if (!found) {
      return {
        name: subjectName,
        classScore: 0,
        examScore: 0,
        finalScore: 0,
        grade: "—",
        remark: "—",
      };
    }

    const hasScore =
      toSafeNumber(found.classScore) > 0 ||
      toSafeNumber(found.examScore) > 0 ||
      toSafeNumber(found.finalScore) > 0;

    if (!hasScore && (!found.grade || found.grade === "—")) {
      return {
        name: subjectName,
        classScore: 0,
        examScore: 0,
        finalScore: 0,
        grade: "—",
        remark: "—",
      };
    }

    const computed = computeSubject(
      subjectName,
      found.classScore,
      found.examScore,
    );

    return {
      ...computed,
      grade: found.grade && found.grade !== "—" ? found.grade : computed.grade,
      remark:
        found.remark && found.remark !== "—" ? found.remark : computed.remark,
    };
  });
}

function rankStudents<T extends { averageScore: string | number }>(
  students: T[],
) {
  const sorted = [...students].sort(
    (a, b) =>
      toSafeNumber(b.averageScore, -Infinity) -
      toSafeNumber(a.averageScore, -Infinity),
  );

  let previousAverage: number | null = null;
  let position = 0;

  return sorted.map((student, index) => {
    const average = toSafeNumber(student.averageScore);

    if (previousAverage === null || average !== previousAverage) {
      position = index + 1;
    }

    previousAverage = average;

    return { ...student, position };
  });
}

function calculateBECE(subjects?: SubjectRecord[] | null): number | "N/A" {
  if (!Array.isArray(subjects) || subjects.length === 0) {
    return "N/A";
  }

  const completed = subjects.filter((subject) => {
    const gradeStr = String(subject.grade ?? "").trim();
    return gradeStr !== "" && gradeStr !== "—" && gradeStr !== "-";
  });

  const coreGrades = completed
    .filter((subject) =>
      CORE_SUBJECTS.has(subject.name.trim().toLowerCase()),
    )
    .map((subject) => Number(subject.grade))
    .filter((grade) => Number.isFinite(grade));

  const electiveGrades = completed
    .filter(
      (subject) => !CORE_SUBJECTS.has(subject.name.trim().toLowerCase()),
    )
    .map((subject) => Number(subject.grade))
    .filter((grade) => Number.isFinite(grade))
    .sort((a, b) => a - b)
    .slice(0, 2);

  if (coreGrades.length < 4 || electiveGrades.length < 2) {
    return "N/A";
  }

  return [...coreGrades, ...electiveGrades].reduce(
    (total, grade) => total + grade,
    0,
  );
}

function sanitizeFileName(name: string): string {
  return (
    name
      .trim()
      .replace(/[<>:"/\\|?*]+/g, "")
      .replace(/\s+/g, "_") || "Student"
  );
}

const noBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: "auto" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
  left: { style: BorderStyle.NONE, size: 0, color: "auto" },
  right: { style: BorderStyle.NONE, size: 0, color: "auto" },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "auto" },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" },
};

export function StudentList({
  className,
  onSaveStudentScores,
}: StudentListProps) {
  const {
    data: students,
    isLoading,
    isError,
  } = useStudents(className);

  const { data: settings } = useSchoolSettings();
  const deleteStudent = useDeleteStudent();
  const [generating, setGenerating] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "summary">("grid");
  const [scoreField, setScoreField] = useState<
    "finalScore" | "classScore" | "examScore"
  >("finalScore");

  const classSubjects = useMemo(() => {
    const base = DEFAULT_CLASS_SUBJECTS[className] || [
      "English Language",
      "Mathematics",
      "Integrated Science",
      "Social Studies",
      "Computing",
    ];
    const seen = new Set(base.map((s) => s.trim().toLowerCase()));
    const extra: string[] = [];

    for (const st of (students as StudentRecord[] | undefined) || []) {
      for (const subj of st.subjects || []) {
        const key = subj.name?.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          extra.push(subj.name.trim());
        }
      }
    }

    return [...base, ...extra];
  }, [className, students]);

  const [draftSubjectsByStudent, setDraftSubjectsByStudent] = useState<
    Record<number, SubjectRecord[]>
  >({});
  const [dirtyStudentIds, setDirtyStudentIds] = useState<
    Record<number, boolean>
  >({});

  useEffect(() => {
    if (!students?.length) {
      setDraftSubjectsByStudent({});
      setDirtyStudentIds({});
      return;
    }

    setDraftSubjectsByStudent((prev) => {
      const next: Record<number, SubjectRecord[]> = {};
      for (const raw of students as StudentRecord[]) {
        if (dirtyStudentIds[raw.id] && prev[raw.id]) {
          next[raw.id] = prev[raw.id];
        } else {
          next[raw.id] = normalizeStudentSubjects(raw, classSubjects);
        }
      }
      return next;
    });
  }, [students, classSubjects, dirtyStudentIds]);

  const enrichedStudents = useMemo(() => {
    const list = ((students || []) as StudentRecord[]).map((student) => {
      const subjects =
        draftSubjectsByStudent[student.id] ||
        normalizeStudentSubjects(student, classSubjects);

      const hasAnyInput = dirtyStudentIds[student.id];
      const totalScore = hasAnyInput
        ? Math.round(
            subjects.reduce((sum, s) => sum + toSafeNumber(s.finalScore), 0) *
              10,
          ) / 10
        : toSafeNumber(student.totalScore);

      const averageScore = hasAnyInput
        ? subjects.length > 0
          ? totalScore / subjects.length
          : 0
        : toSafeNumber(student.averageScore);

      return {
        ...student,
        subjects,
        totalScore,
        averageScore,
      };
    });

    return rankStudents(list);
  }, [students, draftSubjectsByStudent, dirtyStudentIds, classSubjects]);

  const handleScoreChange = (
    studentId: number,
    subjectName: string,
    rawValue: string,
  ) => {
    const numeric = rawValue === "" ? 0 : Math.max(0, toSafeNumber(rawValue));

    setDraftSubjectsByStudent((prev) => {
      const currentList = prev[studentId] || [];
      const updatedList = currentList.map((subj) => {
        if (subj.name !== subjectName) return subj;

        let nextClass = subj.classScore;
        let nextExam = subj.examScore;

        if (scoreField === "classScore") {
          nextClass = Math.min(30, numeric);
        } else if (scoreField === "examScore") {
          nextExam = Math.min(70, numeric);
        } else {
          nextClass = Math.min(30, subj.classScore);
          nextExam = Math.max(0, Math.min(70, numeric - nextClass));
        }

        const computed = computeSubject(subjectName, nextClass, nextExam);
        return {
          ...computed,
          finalScore:
            scoreField === "finalScore"
              ? Math.min(100, numeric)
              : computed.finalScore,
        };
      });

      return { ...prev, [studentId]: updatedList };
    });

    setDirtyStudentIds((prev) => ({ ...prev, [studentId]: true }));
  };

  const handleSaveRow = async (student: (typeof enrichedStudents)[number]) => {
    if (!onSaveStudentScores) return;
    setSavingId(student.id);
    try {
      await onSaveStudentScores({
        studentId: student.id,
        subjects: student.subjects,
        totalScore: student.totalScore,
        averageScore: Number(student.averageScore.toFixed(2)),
      });
      setDirtyStudentIds((prev) => ({ ...prev, [student.id]: false }));
    } finally {
      setSavingId(null);
    }
  };

  const generateWordReports = async () => {
    if (!enrichedStudents.length || generating) return;

    setGenerating(true);

    try {
      for (const student of enrichedStudents) {
        const subjects = Array.isArray(student.subjects)
          ? student.subjects
          : [];

        const subjectRows = [
          new DocxTableRow({
            tableHeader: true,
            children: [
              "Subject",
              "Class /30",
              "Exam /70",
              "Final",
              "Grade",
              "Remark",
            ].map(
              (heading) =>
                new DocxTableCell({
                  shading: {
                    fill: "E0F2F1",
                    type: ShadingType.CLEAR,
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: heading,
                          bold: true,
                          size: 18,
                        }),
                      ],
                    }),
                  ],
                }),
            ),
          }),
          ...subjects.map((subject) => {
            const isUnscored =
              !subject.grade ||
              subject.grade.trim() === "—" ||
              subject.grade.trim() === "-";

            const rowValues = [
              subject.name,
              isUnscored
                ? "—"
                : toSafeNumber(subject.classScore).toFixed(1),
              isUnscored ? "—" : toSafeNumber(subject.examScore).toFixed(1),
              isUnscored ? "—" : String(toSafeNumber(subject.finalScore)),
              subject.grade?.trim() || "—",
              subject.remark?.trim() || "—",
            ];

            return new DocxTableRow({
              children: rowValues.map(
                (value, index) =>
                  new DocxTableCell({
                    children: [
                      new Paragraph({
                        alignment:
                          index === 0 || index === 5
                            ? AlignmentType.LEFT
                            : AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: String(value),
                            size: 18,
                          }),
                        ],
                      }),
                    ],
                  }),
              ),
            });
          }),
        ];

        const summaryRows = [
          `Total Final Score: ${toSafeNumber(student.totalScore)}`,
          `Average: ${toSafeNumber(student.averageScore).toFixed(2)}`,
          `BECE Best 6: ${calculateBECE(subjects)}`,
          `Class Position: ${student.position}`,
        ];

        const report = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1000,
                    right: 1000,
                    bottom: 1000,
                    left: 1000,
                  },
                },
              },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: settings?.schoolName || "SCHOOL NAME",
                      bold: true,
                      size: 32,
                    }),
                  ],
                }),

                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: "STUDENT TERM REPORT CARD",
                      bold: true,
                      size: 24,
                    }),
                  ],
                }),

                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 300 },
                  children: [
                    new TextRun({
                      text: `Academic Year: ${settings?.academicYear || "________"}    Term: ${settings?.term || "________"}`,
                      size: 20,
                    }),
                  ],
                }),

                new Paragraph({
                  spacing: { after: 150 },
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                new Paragraph({
                  spacing: { after: 250 },
                  children: [
                    new TextRun({
                      text: `Class: ${student.className || className}`,
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE,
                  },
                  rows: subjectRows,
                }),

                new Paragraph({
                  spacing: {
                    before: 250,
                    after: 100,
                  },
                  children: [
                    new TextRun({
                      text: "ACADEMIC SUMMARY",
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                ...summaryRows.map(
                  (item) =>
                    new Paragraph({
                      spacing: { after: 80 },
                      children: [
                        new TextRun({
                          text: item,
                          bold: true,
                          size: 20,
                        }),
                      ],
                    }),
                ),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE,
                  },
                  borders: noBorders,
                  rows: [
                    new DocxTableRow({
                      children: [
                        new DocxTableCell({
                          borders: noBorders,
                          children: [
                            new Paragraph({
                              spacing: { before: 700, after: 100 },
                              children: [
                                new TextRun({
                                  text: "________________________",
                                  size: 20,
                                }),
                              ],
                            }),
                            new Paragraph({
                              children: [
                                new TextRun({
                                  text: "Class Teacher Signature",
                                  size: 18,
                                }),
                              ],
                            }),
                          ],
                        }),
                        new DocxTableCell({
                          borders: noBorders,
                          children: [
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              spacing: { before: 700, after: 100 },
                              children: [
                                new TextRun({
                                  text: "________________________",
                                  size: 20,
                                }),
                              ],
                            }),
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              children: [
                                new TextRun({
                                  text: "Headteacher Signature",
                                  size: 18,
                       ts.length
          : 0
        : toSafeNumber(student.averageScore);

      return {
        ...student,
        subjects,
        totalScore,
        averageScore,
      };
    });

    return rankStudents(list);
  }, [students, draftSubjectsByStudent, dirtyStudentIds, classSubjects]);

  const handleScoreChange = (
    studentId: number,
    subjectName: string,
    rawValue: string,
  ) => {
    const numeric = rawValue === "" ? 0 : Math.max(0, toSafeNumber(rawValue));

    setDraftSubjectsByStudent((prev) => {
      const currentList = prev[studentId] || [];
      const updatedList = currentList.map((subj) => {
        if (subj.name !== subjectName) return subj;

        let nextClass = subj.classScore;
        let nextExam = subj.examScore;

        if (scoreField === "classScore") {
          nextClass = Math.min(30, numeric);
        } else if (scoreField === "examScore") {
          nextExam = Math.min(70, numeric);
        } else {
          // Editing combined Final (/100): keep classScore up to 30 and put remainder in examScore up to 70
          nextClass = Math.min(30, subj.classScore);
          nextExam = Math.max(0, Math.min(70, numeric - nextClass));
        }

        const computed = computeSubject(subjectName, nextClass, nextExam);
        return {
          ...computed,
          finalScore:
            scoreField === "finalScore"
              ? Math.min(100, numeric)
              : computed.finalScore,
        };
      });

      return { ...prev, [studentId]: updatedList };
    });

    setDirtyStudentIds((prev) => ({ ...prev, [studentId]: true }));
  };

  const handleSaveRow = async (student: (typeof enrichedStudents)[number]) => {
    if (!onSaveStudentScores) return;
    setSavingId(student.id);
    try {
      await onSaveStudentScores({
        studentId: student.id,
        subjects: student.subjects,
        totalScore: student.totalScore,
        averageScore: Number(student.averageScore.toFixed(2)),
      });
      setDirtyStudentIds((prev) => ({ ...prev, [student.id]: false }));
    } finally {
      setSavingId(null);
    }
  };

  const generateWordReports = async () => {
    if (!enrichedStudents.length || generating) return;

    setGenerating(true);

    try {
      for (const student of enrichedStudents) {
        const subjects = Array.isArray(student.subjects)
          ? student.subjects
          : [];

        const subjectRows = [
          new DocxTableRow({
            tableHeader: true,
            children: [
              "Subject",
              "Class /30",
              "Exam /70",
              "Final",
              "Grade",
              "Remark",
            ].map(
              (heading) =>
                new DocxTableCell({
                  shading: {
                    fill: "E0F2F1",
                    type: ShadingType.CLEAR,
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: heading,
                          bold: true,
                          size: 18,
                        }),
                      ],
                    }),
                  ],
                }),
            ),
          }),
          ...subjects.map((subject) => {
            const isUnscored =
              !subject.grade ||
              subject.grade.trim() === "—" ||
              subject.grade.trim() === "-";

            const rowValues = [
              subject.name,
              isUnscored
                ? "—"
                : toSafeNumber(subject.classScore).toFixed(1),
              isUnscored ? "—" : toSafeNumber(subject.examScore).toFixed(1),
              isUnscored ? "—" : String(toSafeNumber(subject.finalScore)),
              subject.grade?.trim() || "—",
              subject.remark?.trim() || "—",
            ];

            return new DocxTableRow({
              children: rowValues.map(
                (value, index) =>
                  new DocxTableCell({
                    children: [
                      new Paragraph({
                        alignment:
                          index === 0 || index === 5
                            ? AlignmentType.LEFT
                            : AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: String(value),
                            size: 18,
                          }),
                        ],
                      }),
                    ],
                  }),
              ),
            });
          }),
        ];

        const summaryRows = [
          `Total Final Score: ${toSafeNumber(student.totalScore)}`,
          `Average: ${toSafeNumber(student.averageScore).toFixed(2)}`,
          `BECE Best 6: ${calculateBECE(subjects)}`,
          `Class Position: ${student.position}`,
        ];

        const report = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1000,
                    right: 1000,
                    bottom: 1000,
                    left: 1000,
                  },
                },
              },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: settings?.schoolName || "SCHOOL NAME",
                      bold: true,
                      size: 32,
                    }),
                  ],
                }),

                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: "STUDENT TERM REPORT CARD",
                      bold: true,
                      size: 24,
                    }),
                  ],
                }),

                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 300 },
                  children: [
                    new TextRun({
                      text: `Academic Year: ${settings?.academicYear || "________"}    Term: ${settings?.term || "________"}`,
                      size: 20,
                    }),
                  ],
                }),

                new Paragraph({
                  spacing: { after: 150 },
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                new Paragraph({
                  spacing: { after: 250 },
                  children: [
                    new TextRun({
                      text: `Class: ${student.className || className}`,
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE,
                  },
                  rows: subjectRows,
                }),

                new Paragraph({
                  spacing: {
                    before: 250,
                    after: 100,
                  },
                  children: [
                    new TextRun({
                      text: "ACADEMIC SUMMARY",
                      bold: true,
                      size: 22,
                    }),
                  ],
                }),

                ...summaryRows.map(
                  (item) =>
                    new Paragraph({
                      spacing: { after: 80 },
                      children: [
                        new TextRun({
                          text: item,
                          bold: true,
                          size: 20,
                        }),
                      ],
                    }),
                ),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE,
                  },
                  borders: noBorders,
                  rows: [
                    new DocxTableRow({
                      children: [
                        new DocxTableCell({
                          borders: noBorders,
                          children: [
                            new Paragraph({
                              spacing: { before: 700, after: 100 },
                              children: [
                                new TextRun({
                                  text: "________________________",
                                  size: 20,
                                }),
                              ],
                            }),
                            new Paragraph({
                              children: [
                                new TextRun({
                                  text: "Class Teacher Signature",
                                  size: 18,
                                }),
                              ],
                            }),
                          ],
                        }),
                        new DocxTableCell({
                          borders: noBorders,
                          children: [
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              spacing: { before: 700, after: 100 },
                              children: [
                                new TextRun({
                                  text: "________________________",
                                  size: 20,
                                }),
                              ],
                            }),
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              children: [
                                new TextRun({
                                  text: "Headteacher Signature",
                                  size: 18,
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),

                        new DocxTableCell({
                          borders: noBorders,
                          children: [
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              spacing: { before: 700, after: 100 },
                              children: [
                                new TextRun({
                                  text: "________________________",
                                  size: 20,
                                }),
                              ],
                            }),
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              children: [
                                new TextRun({
                                  text: "Headteacher Signature",
                                  size: 18,
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            },
          ],
        });

        const blob = await Packer.toBlob(report);

        saveAs(blob, `${sanitizeFileName(student.name)}_Report.docx`);

        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } catch (error) {
      console.error("Report generation failed:", error);
      alert("Report generation failed. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="mb-2 h-8 w-48" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-14 w-full rounded-xl" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <AlertCircle className="mb-4 h-10 w-10 text-destructive" />
          <h3 className="text-lg font-semibold text-destructive">
            Failed to load
          </h3>
          <p className="mt-1 text-sm text-destructive/80">
            There was a problem retrieving the student registry.
          </p>
        </CardContent>
      </Card>
    );
  }

  const studentsWithPositions = rankStudents(
    (students || []) as StudentRecord[],
  );

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-xl sm:text-2xl">
              {className} Academic Registry
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Ranked by average score. Reports use School Settings.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {students?.length ? (
              <Button
                size="sm"
                onClick={generateWordReports}
                disabled={generating}
                className="gap-2"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="h-4 w-4" />
                )}
                {generating ? "Generating..." : "Generate Class Reports"}
              </Button>
            ) : null}

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-sm font-bold">
              {students?.length || 0}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-hidden">
        {!students?.length ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-muted/20 py-16 text-center">
            <Users className="mb-4 h-10 w-10 text-muted-foreground" />
            <h3 className="text-xl font-bold">No students in {className}</h3>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">
              Register students in this class to build its academic registry
              and generate reports.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="w-16 text-center">Pos</TableHead>
                  <TableHead>Student Name</TableHead>
                  <TableHead className="w-24 text-right">Total</TableHead>
                  <TableHead className="w-24 text-right">Average</TableHead>
                  <TableHead className="w-14 text-center">Action</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {studentsWithPositions.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-bold text-primary">
                      {student.position}
                    </TableCell>

                    <TableCell className="font-medium">
                      {student.name}
                    </TableCell>

                    <TableCell className="text-right">
                      {toSafeNumber(student.totalScore)}
                    </TableCell>

                    <TableCell className="text-right font-semibold">
                      {toSafeNumber(student.averageScore).toFixed(2)}
                    </TableCell>

                    <TableCell className="text-center">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Delete student"
                        disabled={deleteStudent.isPending}
                        onClick={() => {
                          const confirmed = window.confirm(
                            `Delete ${student.name} from ${className}? This cannot be undone.`,
                          );

                          if (confirmed) {
                            deleteStudent.mutate(student.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
