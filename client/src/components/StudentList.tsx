import { useStudents, useDeleteStudent, useSchoolSettings, useCreateStudent, useUpdateStudent } from "@/hooks/use-students";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash2, Users, AlertCircle, FileDown, Loader2, Save, Plus, Eraser } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { Document, Packer, Paragraph, TextRun, Table as DocxTable, TableRow as DocxTableRow, TableCell as DocxTableCell, AlignmentType, WidthType, BorderStyle, VerticalAlign, ImageRun, ShadingType, Header, Footer, PageOrientation, Margins, HorizontalPositionAlign, VerticalPositionAlign, TextWrappingType } from "docx";
import { saveAs } from "file-saver";
import type { Subject } from "@shared/schema";

const SUBJECT_DEFS = [
  { full: "English Language", short: "ENG" },
  { full: "Mathematics", short: "MTH" },
  { full: "Integrated Science", short: "SCI" },
  { full: "Social Studies", short: "SST" },
  { full: "ICT", short: "ICT" },
  { full: "RME", short: "RME" },
  { full: "Creative Arts & Design", short: "CAD" },
  { full: "Career Technology", short: "CTE" },
  { full: "Arabic", short: "ARB" },
];

function calcFinal(cs: number, es: number) {
  if (cs === 0 && es === 0) return 0;
  return Math.round(cs + es * 0.7);
}

function gradeRemarkFor(score: number) {
  if (score >= 90) return { grade: "1", remark: "Highly Proficient" };
  if (score >= 80) return { grade: "2", remark: "Proficient" };
  if (score >= 70) return { grade: "3", remark: "Approaching Proficiency" };
  if (score >= 60) return { grade: "4", remark: "Highly Developing" };
  if (score >= 55) return { grade: "5", remark: "Developing" };
  if (score >= 50) return { grade: "6", remark: "Emerging" };
  if (score >= 45) return { grade: "7", remark: "Emerging" };
  if (score >= 40) return { grade: "8", remark: "Needs Improvement" };
  return { grade: "9", remark: "Needs Improvement" };
}

function buildSubjectsForSave(subjects: Subject[]): Subject[] {
  return subjects.map(s => {
    const isBlank = s.classScore === 0 && s.examScore === 0;
    if (isBlank) return { ...s, finalScore: 0, grade: "—", remark: "—" };
    const finalScore = calcFinal(s.classScore, s.examScore);
    const { grade, remark } = gradeRemarkFor(finalScore);
    return { ...s, finalScore, grade, remark };
  });
}

function blankSubjects(): Subject[] {
  return SUBJECT_DEFS.map(d => ({
    name: d.full,
    classScore: 0,
    examScore: 0,
    finalScore: 0,
    grade: "9",
    remark: "Needs Improvement",
  }));
}

interface StudentListProps {
  onEditStudent?: (student: any) => void;
  selectedClass?: string;
}

export function StudentList({ selectedClass }: StudentListProps) {
  const { data: allStudents, isLoading, isError } = useStudents();
  const students = selectedClass
    ? (allStudents || []).filter((s) => s.class === selectedClass)
    : allStudents;
  const { data: settings } = useSchoolSettings();
  const deleteStudent = useDeleteStudent();
  const { toast } = useToast();
  const [scoreMode, setScoreMode] = useState<"class" | "exam">("class");

  // ─── SAVE-ALL ORCHESTRATION ────────────────────────────────
  // Each EditableRow registers a saver function here while it has unsaved
  // changes. The Save All button below runs every registered saver in parallel.
  const saversRef = useRef<Map<number, () => Promise<void>>>(new Map());
  const [dirtyCount, setDirtyCount] = useState(0);
  const [savingAll, setSavingAll] = useState(false);

  const registerSaver = useCallback((id: number, saver: (() => Promise<void>) | null) => {
    if (saver) saversRef.current.set(id, saver);
    else saversRef.current.delete(id);
    setDirtyCount(saversRef.current.size);
  }, []);

  const handleSaveAll = useCallback(async () => {
    const savers = Array.from(saversRef.current.values());
    if (savers.length === 0) return;
    const total = savers.length;
    setSavingAll(true);
    try {
      const results = await Promise.allSettled(savers.map(s => s()));
      const failed = results.filter(r => r.status === "rejected").length;
      const succeeded = total - failed;
      if (failed === 0) {
        toast({ title: "All changes saved", description: `${succeeded} student record${succeeded === 1 ? "" : "s"} updated successfully.` });
      } else {
        toast({
          title: "Saved with errors",
          description: `${succeeded} succeeded, ${failed} failed. Please retry the rows that didn't save.`,
          variant: "destructive",
        });
      }
    } finally {
      setSavingAll(false);
    }
  }, [toast]);

  const calculateBECE = (subjects: any[]) => {
    const cores = ["English Language", "Mathematics", "Integrated Science", "Social Studies"];
    const coreScores = subjects
      .filter(s => cores.includes(s.name) && s.grade !== "—")
      .map(s => Number(s.grade));
    
    const electives = subjects
      .filter(s => !cores.includes(s.name) && s.grade !== "—")
      .sort((a, b) => Number(a.grade) - Number(b.grade))
      .slice(0, 2)
      .map(s => Number(s.grade));

    if (coreScores.length < 4) return "N/A";
    const total = coreScores.reduce((a, b) => a + b, 0) + (electives.length > 0 ? electives.reduce((a, b) => a + b, 0) : 0);
    return total;
  };

  const calculateSubjectPositions = (allStudents: any[]) => {
    const subjectPositions: Record<string, Record<number, number>> = {};
    const subjectNames = allStudents[0]?.subjects.map((s: any) => s.name) || [];

      subjectNames.forEach((subjectName: string) => {
        const scores = allStudents
          .map(student => ({
            id: student.id,
            score: student.subjects.find((s: any) => s.name === subjectName)?.finalScore || 0
          }))
          .sort((a, b) => b.score - a.score);

        let lastScore = -1;
        let lastPos = 0;
        const positions: Record<number, number> = {};
        
        scores.forEach((s, i) => {
          if (s.score !== lastScore) {
            lastPos = i + 1;
          }
          lastScore = s.score;
          positions[s.id] = lastPos;
        });
        subjectPositions[subjectName] = positions;
      });
    return subjectPositions;
  };

  const calculateRanking = (items: any[]) => {
    const sorted = [...items].sort((a, b) => Number(b.averageScore) - Number(a.averageScore));
    let lastAvg = -1;
    let lastPos = 0;
    return sorted.map((s, i) => {
      const currentAvg = Number(s.averageScore);
      if (currentAvg !== lastAvg) {
        lastPos = i + 1;
      }
      lastAvg = currentAvg;
      return { ...s, position: lastPos };
    });
  };

  const generateSummarySheet = async () => {
    if (!students || students.length === 0) return;

    const passMark = Number(settings?.passMark ?? 50);
    const studentsWithPos = calculateRanking(students);
    const avgScores = studentsWithPos.map(s => Number(s.averageScore));
    const classAverage = (avgScores.reduce((a, b) => a + b, 0) / avgScores.length).toFixed(2);
    const highestAvg = Math.max(...avgScores).toFixed(2);
    const lowestAvg = Math.min(...avgScores).toFixed(2);

    const allSubjectNames: string[] = students[0]?.subjects.map((s: Subject) => s.name) || [];

    // Per-subject pass counts
    const subjectPassCounts: Record<string, number> = {};
    const subjectScoredCounts: Record<string, number> = {};
    const subjectScoreTotals: Record<string, number> = {};
    allSubjectNames.forEach(n => {
      subjectPassCounts[n] = 0;
      subjectScoredCounts[n] = 0;
      subjectScoreTotals[n] = 0;
    });

    studentsWithPos.forEach(student => {
      student.subjects.forEach((s: Subject) => {
        if (s.grade === "—") return;
        subjectScoredCounts[s.name] = (subjectScoredCounts[s.name] || 0) + 1;
        subjectScoreTotals[s.name] = (subjectScoreTotals[s.name] || 0) + Number(s.finalScore);
        if (Number(s.finalScore) >= passMark) {
          subjectPassCounts[s.name] = (subjectPassCounts[s.name] || 0) + 1;
        }
      });
    });

    // Overall pass/fail (based on student's average)
    const totalStudents = studentsWithPos.length;
    const totalPassed = studentsWithPos.filter(s => Number(s.averageScore) >= passMark).length;
    const totalFailed = totalStudents - totalPassed;
    const passPercent = totalStudents > 0 ? ((totalPassed / totalStudents) * 100).toFixed(1) : "0.0";
    const failPercent = totalStudents > 0 ? ((totalFailed / totalStudents) * 100).toFixed(1) : "0.0";

    const subjectAbbr: Record<string, string> = {"ICT": "Computing",
      "English Language": "Eng Lang",
      "Mathematics": "Math",
      "Integrated Science": "Int. Sci",
      "Social Studies": "Soc. Stu",
      "Creative Arts & Design": "CAD",
      "Career Technology": "C. Tech",
    };

    const tableBorders = {
      top: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
      left: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
      right: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "D7E8D5" },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "D7E8D5" },
    };
    const makeSummaryRow = (values: string[], widths: number[], isHeader: boolean, rowIndex = 0) =>
      new DocxTableRow({
        tableHeader: isHeader,
        children: values.map((text, cellIndex) =>
          new DocxTableCell({
            width: { size: widths[cellIndex], type: WidthType.PERCENTAGE },
            shading: {
              fill: isHeader ? "1B5E20" : rowIndex % 2 === 0 ? "F5F8F4" : "FFFFFF",
              type: ShadingType.CLEAR,
            },
            borders: tableBorders,
            verticalAlign: VerticalAlign.CENTER,
            children: [new Paragraph({
              alignment: cellIndex === 1 && !isHeader ? AlignmentType.LEFT : AlignmentType.CENTER,
              spacing: { before: 50, after: 50 },
              children: [new TextRun({
                text,
                bold: isHeader,
                size: isHeader ? 14 : 13,
                color: isHeader ? "FFFFFF" : undefined,
              })],
            })],
          })
        ),
      });

    const studentHeaders = [
      "Pos",
      "Student Name",
      "Average",
      "Overall Grade",
      ...allSubjectNames.map(name => subjectAbbr[name] || name),
    ];
    const studentColumnWidths = [
      5,
      20,
      8,
      9,
      ...allSubjectNames.map(() => 58 / Math.max(allSubjectNames.length, 1)),
    ];
    const studentHeaderRow = makeSummaryRow(studentHeaders, studentColumnWidths, true);
    const studentRows = studentsWithPos.map((student, rowIndex) => {
      const hasGrades = student.subjects.some((s: Subject) => s.grade !== "—");
      const subjectGrades = allSubjectNames.map(name => {
  const subject = student.subjects.find((s: Subject) => s.name === name);
  return subject && subject.grade !== "—"
    ? Number(subject.finalScore).toFixed(2)
    : "—";
});
      const overallGrade = hasGrades
        ? gradeRemarkFor(Number(student.averageScore)).grade
        : "—";

      return makeSummaryRow([
        student.position.toString(),
        student.name === "ICT" ? "Computing" : name,
        Number(student.averageScore).toFixed(2),
        overallGrade,
        ...subjectGrades,
      ], studentColumnWidths, false, rowIndex);
    });

    const subjectHeaders = [
      "Subject",
      "Students Assessed",
      "Passed",
      "Pass Rate",
      "Failed",
      "Fail Rate",
      "Average Score",
    ];
    const subjectColumnWidths = [24, 16, 12, 12, 12, 12, 12];
    const subjectHeaderRow = makeSummaryRow(subjectHeaders, subjectColumnWidths, true);
    const subjectRows = allSubjectNames.map((name, rowIndex) => {
      const assessed = subjectScoredCounts[name] || 0;
      const passed = subjectPassCounts[name] || 0;
      const failed = assessed - passed;
      const passRate = assessed > 0 ? `${((passed / assessed) * 100).toFixed(1)}%` : "—";
      const failRate = assessed > 0 ? `${((failed / assessed) * 100).toFixed(1)}%` : "—";
      const average = assessed > 0
        ? (subjectScoreTotals[name] / assessed).toFixed(1)
        : "—";

      return makeSummaryRow([
        name,
        assessed.toString(),
        passed.toString(),
        passRate,
        failed.toString(),
        failRate,
        average,
      ], subjectColumnWidths, false, rowIndex);
    });

    const totalSubjectEntries = Object.values(subjectScoredCounts).reduce((sum, count) => sum + count, 0);
    const totalSubjectPasses = Object.values(subjectPassCounts).reduce((sum, count) => sum + count, 0);
    const totalSubjectFails = totalSubjectEntries - totalSubjectPasses;
    const overallSubjectPassRate = totalSubjectEntries > 0
      ? `${((totalSubjectPasses / totalSubjectEntries) * 100).toFixed(1)}%`
      : "—";
    const overallSubjectFailRate = totalSubjectEntries > 0
      ? `${((totalSubjectFails / totalSubjectEntries) * 100).toFixed(1)}%`
      : "—";
    const subjectTotalsRow = makeSummaryRow([
      "All Subjects",
      totalSubjectEntries.toString(),
      totalSubjectPasses.toString(),
      overallSubjectPassRate,
      totalSubjectFails.toString(),
      overallSubjectFailRate,
      "—",
    ], subjectColumnWidths, false, subjectRows.length);

    const doc = new Document({
      sections: [{
        properties: {
          page: {
            margin: { top: 720, right: 540, bottom: 720, left: 540 },
            orientation: PageOrientation.LANDSCAPE,
          },
        },
        children: [
          new Paragraph({
            children: [new TextRun({ text: `${settings?.schoolName || "SCHOOL"} — Class Summary Sheet`, bold: true, size: 32, color: "1B5E20" })],
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
          }),
          new Paragraph({
            children: [new TextRun({ text: `${selectedClass || ""} • ${settings?.term || ""} • ${settings?.academicYear || ""} • Pass Mark: ${passMark}%`, size: 18, color: "555555" })],
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
          }),
          new Paragraph({
            children: [new TextRun({ text: "STUDENT PERFORMANCE", bold: true, size: 20, color: "1B5E20" })],
            spacing: { before: 80, after: 100 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: "1B5E20" } },
          }),
          new DocxTable({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableBorders,
            rows: [studentHeaderRow, ...studentRows],
          }),
          new Paragraph({
            children: [new TextRun({ text: "SUBJECT PERFORMANCE", bold: true, size: 20, color: "1B5E20" })],
            spacing: { before: 250, after: 100 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: "1B5E20" } },
          }),
          new DocxTable({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableBorders,
            rows: [subjectHeaderRow, ...subjectRows, subjectTotalsRow],
          }),

          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [
              new TextRun({ text: "OVERALL CLASS RESULTS  ", bold: true, size: 16, color: "1B5E20" }),
              new TextRun({ text: `${totalStudents} students  |  ${totalPassed} passed (${passPercent}%)  |  ${totalFailed} failed (${failPercent}%)`, size: 16 }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "Class Average: ", bold: true, size: 16 }),
              new TextRun({ text: `${classAverage}%`, size: 16 }),
              new TextRun({ text: "   |   Highest Average: ", bold: true, size: 16 }),
              new TextRun({ text: `${highestAvg}%`, size: 16 }),
              new TextRun({ text: "   |   Lowest Average: ", bold: true, size: 16 }),
              new TextRun({ text: `${lowestAvg}%`, size: 16 }),
            ],
          }),
        ],
      }],
    });

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `Class_Summary_${selectedClass || "Report"}_${settings?.term || ""}.docx`);
  };

  const circularizeImage = (dataUrl: string, size: number, opacity = 1): Promise<Uint8Array> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d")!;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = opacity;
        ctx.drawImage(img, 0, 0, size, size);
        const circularDataUrl = canvas.toDataURL("image/png");
        const base64 = circularDataUrl.split(",")[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        resolve(bytes);
      };
      img.onerror = reject;
      img.src = dataUrl;
    });

  const generateWordReports = async () => {
    if (!students || students.length === 0) return;

    const studentsWithPos = calculateRanking(students);
    const subjectPosMap = calculateSubjectPositions(studentsWithPos);

    let logoBytes: Uint8Array | null = null;
    let fadedLogoBytes: Uint8Array | null = null;
    if (settings?.logo) {
      try {
        [logoBytes, fadedLogoBytes] = await Promise.all([
          circularizeImage(settings.logo, 300, 1),
          circularizeImage(settings.logo, 420, 0.28),
        ]);
      } catch (e) {
        console.error("Failed to process logo", e);
      }
    }

    const noBorder = {
      top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE },
    };

    const makeLogoRun = (w = 80, h = 80) =>
      logoBytes
        ? new ImageRun({ data: logoBytes, transformation: { width: w, height: h }, type: "png" })
        : new TextRun("");

    for (const student of studentsWithPos) {
      const beceScore = calculateBECE(student.subjects);

      // ── SUBJECT TABLE ROWS ──
      const subjectColWidths = [28, 12, 12, 14, 8, 8, 18]; // % totalling 100
      const subjectHeaderLabels = ["Subject", "Class Score (/30)", "Exam Score (70%)", "Total Score (100%)", "Grade", "Pos", "Remarks"];
      const subjectRows = [
        new DocxTableRow({
          tableHeader: true,
          children: subjectHeaderLabels.map((text, ci) =>
            new DocxTableCell({
              width: { size: subjectColWidths[ci], type: WidthType.PERCENTAGE },
              shading: { fill: "2E7D32", type: ShadingType.CLEAR },
              verticalAlign: VerticalAlign.CENTER,
              children: [new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 80 },
                children: [new TextRun({ text, bold: true, size: 16, color: "FFFFFF" })],
              })],
            })
          ),
        }),
        ...student.subjects.map((s, idx) => {
          const isBlank = s.grade === "—";
          const vals = [
            s.name,
            isBlank ? "—" : s.classScore.toString(),
            isBlank ? "—" : (s.examScore * 0.7).toFixed(1),
            isBlank ? "—" : s.finalScore.toString(),
            isBlank ? "—" : s.grade,
            isBlank ? "—" : subjectPosMap[s.name][student.id].toString(),
            s.remark,
          ];
          return new DocxTableRow({
            children: vals.map((text, ci) =>
              new DocxTableCell({
                width: { size: subjectColWidths[ci], type: WidthType.PERCENTAGE },
                shading: idx % 2 === 0 ? { fill: "F1F8E9", type: ShadingType.CLEAR } : undefined,
                verticalAlign: VerticalAlign.CENTER,
                children: [new Paragraph({
                  alignment: ci === 0 || ci === 6 ? AlignmentType.LEFT : AlignmentType.CENTER,
                  spacing: { before: 60, after: 60 },
                  children: [new TextRun({ text, size: 16 })],
                })],
              })
            ),
          });
        }),
      ];

      const doc = new Document({
        styles: {
          default: {
            document: { run: { font: "Arial" } },
          },
        },
        sections: [{
          properties: {
            page: { margin: { top: 720, right: 720, bottom: 1000, left: 720 }, orientation: PageOrientation.PORTRAIT },
          },

          // ── FADED CIRCULAR WATERMARK ──
          headers: {
            default: new Header({
              children: [
                new Paragraph({
                  children: fadedLogoBytes ? [
                    new ImageRun({
                      data: fadedLogoBytes,
                      transformation: { width: 420, height: 420 },
                      type: "png",
                      floating: {
                        horizontalPosition: { align: HorizontalPositionAlign.CENTER },
                        verticalPosition: { align: VerticalPositionAlign.CENTER },
                        behindDocument: true,
                        wrap: { type: TextWrappingType.NONE },
                      },
                    }),
                  ] : [],
                }),
              ],
            }),
          },

          // ── FOOTER ──
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  shading: { fill: "FFD600", type: ShadingType.CLEAR },
                  border: {
                    top: { style: BorderStyle.SINGLE, size: 6, color: "1B5E20" },
                    bottom: { style: BorderStyle.SINGLE, size: 6, color: "1B5E20" },
                  },
                  spacing: { before: 60, after: 60 },
                  children: [new TextRun({ text: `Next Term Resumes On:  ${settings?.reopeningDate || "________________________________"}`, bold: true, size: 20, color: "1B5E20" })],
                }),
              ],
            }),
          },

          children: [

            // ═══════════════════════════════════════════
            // 1. HEADER: Logo | School Name | Logo
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noBorder,
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      width: { size: 14, type: WidthType.PERCENTAGE },
                      shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                      verticalAlign: VerticalAlign.CENTER,
                      children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 80 }, children: [makeLogoRun(80, 80)] })],
                    }),
                    new DocxTableCell({
                      width: { size: 72, type: WidthType.PERCENTAGE },
                      shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                      verticalAlign: VerticalAlign.CENTER,
                      children: [
                        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 40 }, children: [new TextRun({ text: (settings?.schoolName || "SCHOOL NAME").toUpperCase(), bold: true, size: 26, color: "FFFFFF" })] }),
                        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 20 }, children: [new TextRun({ text: "P. O. Box .... WA – UW/R  |  Contact: 0245531109", size: 16, color: "C8E6C9" })] }),
                        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 80 }, children: [new TextRun({ text: "Location: Wa – Tumu Road, Kperisi", size: 16, color: "C8E6C9" })] }),
                      ],
                    }),
                    new DocxTableCell({
                      width: { size: 14, type: WidthType.PERCENTAGE },
                      shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                      verticalAlign: VerticalAlign.CENTER,
                      children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 80 }, children: [makeLogoRun(80, 80)] })],
                    }),
                  ],
                }),
              ],
            }),

            // ═══════════════════════════════════════════
            // 2. YELLOW TITLE BAR
            // ═══════════════════════════════════════════
            new Paragraph({
              alignment: AlignmentType.CENTER,
              shading: { fill: "FFD600", type: ShadingType.CLEAR },
              spacing: { before: 0, after: 0 },
              border: {
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
              },
              children: [new TextRun({ text: "LEARNER'S ACADEMIC TERMINAL REPORT", bold: true, size: 22, color: "1B5E20" })],
            }),

            // ═══════════════════════════════════════════
            // 3. STUDENT INFORMATION GRID
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                left: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                right: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                insideHorizontal: { style: BorderStyle.DOTTED, size: 2, color: "A5D6A7" },
                insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
              },
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: "FFFDE7", type: ShadingType.CLEAR },
                      children: [
                        new Paragraph({ spacing: { before: 60, after: 40 }, children: [new TextRun({ text: `Student Name:  ${student.name}`, bold: true, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Admission No:  _______________`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Class / Form:    ${student.class}`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Term:                ${settings?.term || "___________"}`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 60 }, children: [new TextRun({ text: `Academic Year: ${settings?.academicYear || "___________"}`, size: 18 })] }),
                      ],
                    }),
                    new DocxTableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: "FFFDE7", type: ShadingType.CLEAR },
                      children: [
                        new Paragraph({ spacing: { before: 60, after: 40 }, children: [new TextRun({ text: `Number on Roll:     ${studentsWithPos.length}`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Position in Class:   ${student.position}`, bold: true, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Average Score:      ${student.averageScore}`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 40 }, children: [new TextRun({ text: `Vacation Date:       ${settings?.vacationDate || "_______________"}`, size: 18 })] }),
                        new Paragraph({ spacing: { before: 0, after: 60 }, children: [new TextRun({ text: "", size: 18 })] }),
                      ],
                    }),
                  ],
                }),
              ],
            }),

            new Paragraph({ text: "", spacing: { before: 0, after: 60 } }),

            // ═══════════════════════════════════════════
            // 4. SUBJECT PERFORMANCE TABLE
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                left: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                right: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
                insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
              },
              rows: subjectRows,
            }),

            new Paragraph({ text: "", spacing: { before: 0, after: 60 } }),

            // ═══════════════════════════════════════════
            // 5. AGGREGATE + ATTENDANCE (side by side)
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noBorder,
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: "FFD600", type: ShadingType.CLEAR },
                      verticalAlign: VerticalAlign.CENTER,
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        bottom: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        left: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        right: { style: BorderStyle.NONE },
                      },
                      children: [new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: `  AGGREGATE SCORE:   ${beceScore}`, bold: true, size: 20, color: "1B5E20" })] })],
                    }),
                    new DocxTableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: "C8E6C9", type: ShadingType.CLEAR },
                      verticalAlign: VerticalAlign.CENTER,
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        bottom: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        left: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                        right: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                      },
                      children: [new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun({ text: "  ATTENDANCE:   _______________", bold: true, size: 20, color: "1B5E20" })] })],
                    }),
                  ],
                }),
              ],
            }),

            new Paragraph({ text: "", spacing: { before: 0, after: 60 } }),

            // ═══════════════════════════════════════════
            // 6. CONDUCT TABLE + TEACHER REMARKS
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 65, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                left: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                right: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" },
                insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
                insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
              },
              rows: [
                ...[["Attitude", "F1F8E9"], ["Conduct", "FFFFFF"], ["Interest", "F1F8E9"]].map(([label, altFill]) =>
                  new DocxTableRow({
                    children: [
                      new DocxTableCell({
                        width: { size: 35, type: WidthType.PERCENTAGE },
                        shading: { fill: "A5D6A7", type: ShadingType.CLEAR },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [new Paragraph({ spacing: { before: 60, after: 60 }, children: [new TextRun({ text: label, bold: true, size: 18 })] })],
                      }),
                      new DocxTableCell({
                        width: { size: 65, type: WidthType.PERCENTAGE },
                        shading: { fill: altFill, type: ShadingType.CLEAR },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [new Paragraph({ spacing: { before: 60, after: 60 }, children: [new TextRun({ text: "________________________________", size: 18 })] })],
                      }),
                    ],
                  })
                ),
              ],
            }),

            new Paragraph({
              spacing: { before: 100, after: 60 },
              children: [new TextRun({ text: "Class Teacher's Remarks:  _______________________________________________", bold: true, size: 18 })],
            }),
            new Paragraph({
              spacing: { before: 60, after: 100 },
              children: [new TextRun({ text: "Head Teacher's Remarks:   _______________________________________________", bold: true, size: 18 })],
            }),

            // ═══════════════════════════════════════════
            // 8. GRADING SYSTEM + BILLS (side by side)
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noBorder,
              rows: [
                new DocxTableRow({
                  children: [
                    // Grading System
                    new DocxTableCell({
                      width: { size: 56, type: WidthType.PERCENTAGE },
                      borders: noBorder,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          shading: { fill: "2E7D32", type: ShadingType.CLEAR },
                          spacing: { before: 60, after: 60 },
                          children: [new TextRun({ text: "GRADING SYSTEM", bold: true, size: 18, color: "FFFFFF" })],
                        }),
                        new DocxTable({
                          width: { size: 100, type: WidthType.PERCENTAGE },
                          borders: {
                            top: { style: BorderStyle.SINGLE, size: 2, color: "2E7D32" },
                            bottom: { style: BorderStyle.SINGLE, size: 2, color: "2E7D32" },
                            left: { style: BorderStyle.SINGLE, size: 2, color: "2E7D32" },
                            right: { style: BorderStyle.SINGLE, size: 2, color: "2E7D32" },
                            insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
                            insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "A5D6A7" },
                          },
                          rows: [
                            [["Grade", true, "A5D6A7"], ["Range", true, "A5D6A7"], ["Remark", true, "A5D6A7"]],
                            [["1", false, "FFFFFF"], ["90–100", false, "FFFFFF"], ["Highly Proficient", false, "FFFFFF"]],
                            [["2", false, "F1F8E9"], ["80–89", false, "F1F8E9"], ["Proficient", false, "F1F8E9"]],
                            [["3", false, "FFFFFF"], ["70–79", false, "FFFFFF"], ["Approaching Proficiency", false, "FFFFFF"]],
                            [["4", false, "F1F8E9"], ["60–69", false, "F1F8E9"], ["Highly Developing", false, "F1F8E9"]],
                            [["5", false, "FFFFFF"], ["55–59", false, "FFFFFF"], ["Developing", false, "FFFFFF"]],
                            [["6", false, "F1F8E9"], ["50–54", false, "F1F8E9"], ["Emerging", false, "F1F8E9"]],
                            [["7", false, "FFFFFF"], ["45–49", false, "FFFFFF"], ["Emerging", false, "FFFFFF"]],
                            [["8", false, "F1F8E9"], ["40–44", false, "F1F8E9"], ["Needs Improvement", false, "F1F8E9"]],
                            [["9", false, "FFFFFF"], ["0–39", false, "FFFFFF"], ["Needs Improvement", false, "FFFFFF"]],
                          ].map(row =>
                            new DocxTableRow({
                              children: (row as [string, boolean, string][]).map(([t, bold, fill]) =>
                                new DocxTableCell({
                                  shading: { fill, type: ShadingType.CLEAR },
                                  verticalAlign: VerticalAlign.CENTER,
                                  children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 40 }, children: [new TextRun({ text: t, bold, size: 14 })] })],
                                })
                              ),
                            })
                          ),
                        }),
                      ],
                    }),

                    // Spacer
                    new DocxTableCell({ width: { size: 4, type: WidthType.PERCENTAGE }, borders: noBorder, children: [] }),

                    // Bills for Next Term — 3-column table
                    new DocxTableCell({
                      width: { size: 40, type: WidthType.PERCENTAGE },
                      borders: noBorder,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          shading: { fill: "FFD600", type: ShadingType.CLEAR },
                          border: {
                            top: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            bottom: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            left: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            right: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                          },
                          spacing: { before: 60, after: 60 },
                          children: [new TextRun({ text: "BILLS FOR NEXT TERM", bold: true, size: 18, color: "1B5E20" })],
                        }),
                        new DocxTable({
                          width: { size: 100, type: WidthType.PERCENTAGE },
                          borders: {
                            top: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            bottom: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            left: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            right: { style: BorderStyle.SINGLE, size: 4, color: "1B5E20" },
                            insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "1B5E20" },
                            insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "1B5E20" },
                          },
                          rows: [
                            // Header row
                            new DocxTableRow({
                              tableHeader: true,
                              children: [
                                new DocxTableCell({
                                  width: { size: 50, type: WidthType.PERCENTAGE },
                                  shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Item", bold: true, size: 16, color: "FFFFFF" })] })],
                                }),
                                new DocxTableCell({
                                  width: { size: 30, type: WidthType.PERCENTAGE },
                                  shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Amount (GH₵)", bold: true, size: 16, color: "FFFFFF" })] })],
                                }),
                                new DocxTableCell({
                                  width: { size: 20, type: WidthType.PERCENTAGE },
                                  shading: { fill: "1B5E20", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Remarks", bold: true, size: 16, color: "FFFFFF" })] })],
                                }),
                              ],
                            }),
                            // Arrears row
                            new DocxTableRow({
                              children: [
                                new DocxTableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Arrears", size: 16 })] })] }),
                                new DocxTableCell({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "__________", size: 16 })] })] }),
                                new DocxTableCell({ children: [new Paragraph({ children: [new TextRun({ text: "________", size: 14, color: "777777" })] })] }),
                              ],
                            }),
                            // Next Term Bill row
                            new DocxTableRow({
                              children: [
                                new DocxTableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Next Term Bill", size: 16 })] })] }),
                                new DocxTableCell({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "__________", size: 16 })] })] }),
                                new DocxTableCell({ children: [new Paragraph({ children: [new TextRun({ text: "________", size: 14, color: "777777" })] })] }),
                              ],
                            }),
                            // Total row
                            new DocxTableRow({
                              children: [
                                new DocxTableCell({
                                  shading: { fill: "FFFDE7", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ children: [new TextRun({ text: "TOTAL", bold: true, size: 16, color: "1B5E20" })] })],
                                }),
                                new DocxTableCell({
                                  shading: { fill: "FFFDE7", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "__________", bold: true, size: 16, color: "1B5E20" })] })],
                                }),
                                new DocxTableCell({
                                  shading: { fill: "FFFDE7", type: ShadingType.CLEAR },
                                  children: [new Paragraph({ children: [new TextRun({ text: "________", size: 14, color: "777777" })] })],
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
            }),

            new Paragraph({ text: "", spacing: { before: 0, after: 80 } }),

            // ═══════════════════════════════════════════
            // 9. PROMOTION STATUS (Term 3 only)
            // ═══════════════════════════════════════════
            ...(settings?.term === "Term 3" ? (() => {
              const isPromoted = Number(student.averageScore) >= Number(settings?.passMark ?? 50);
              const nextClassMap: Record<string, string> = {
                "Basic 7": "Basic 8",
                "Basic 8": "Basic 9",
                "Basic 9": "Senior High School",
              };
              const nextClass = nextClassMap[student.class] || "Next Class";
              const label = isPromoted ? `✔  PROMOTED TO ${nextClass.toUpperCase()}` : `✘  REPEATED — NOT PROMOTED`;
              const fill       = isPromoted ? "1B5E20" : "B71C1C";
              const lightFill  = isPromoted ? "E8F5E9" : "FFEBEE";
              return [new DocxTable({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top:    { style: BorderStyle.SINGLE, size: 6, color: fill },
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: fill },
                  left:   { style: BorderStyle.SINGLE, size: 6, color: fill },
                  right:  { style: BorderStyle.SINGLE, size: 6, color: fill },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical:   { style: BorderStyle.NONE },
                },
                rows: [new DocxTableRow({
                  children: [new DocxTableCell({
                    shading: { fill: lightFill, type: ShadingType.CLEAR },
                    verticalAlign: VerticalAlign.CENTER,
                    children: [new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 100, after: 100 },
                      children: [new TextRun({ text: label, bold: true, size: 28, color: fill })],
                    })],
                  })],
                })],
              }),
              new Paragraph({ text: "", spacing: { before: 0, after: 80 } })];
            })() : []),

            // ═══════════════════════════════════════════
            // 10. SIGNATURES
            // ═══════════════════════════════════════════
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noBorder,
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      width: { size: 48, type: WidthType.PERCENTAGE },
                      borders: noBorder,
                      children: [
                        new Paragraph({ spacing: { before: 0, after: 0 }, children: [new TextRun({ text: "Head Teacher's Signature & Stamp", bold: true, size: 18, color: "2E7D32" })] }),
                        new Paragraph({
                          spacing: { before: 60, after: 0 },
                          border: { top: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" } },
                          children: [new TextRun({ text: "  Date: _______________", size: 16, color: "555555" })],
                        }),
                        new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 20, after: 0 }, children: [new TextRun({ text: "◯  (Official Stamp)", size: 20, color: "2E7D32" })] }),
                      ],
                    }),
                    new DocxTableCell({ width: { size: 4, type: WidthType.PERCENTAGE }, borders: noBorder, children: [] }),
                    new DocxTableCell({
                      width: { size: 48, type: WidthType.PERCENTAGE },
                      borders: noBorder,
                      children: [
                        new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 0, after: 0 }, children: [new TextRun({ text: "Class Teacher's Signature", bold: true, size: 18, color: "2E7D32" })] }),
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          spacing: { before: 60, after: 0 },
                          border: { top: { style: BorderStyle.SINGLE, size: 4, color: "2E7D32" } },
                          children: [new TextRun({ text: "Date: _______________  ", size: 16, color: "555555" })],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }],
      });

      const blob = await Packer.toBlob(doc);
      saveAs(blob, `${student.name.replace(/\s+/g, '_')}_Report.docx`);
    }
  };

  if (isLoading) {
    return (
      <Card className="glass-card border-none sm:border-solid">
        <CardHeader>
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="glass-card border-destructive/20 bg-destructive/5">
        <CardContent className="pt-6 flex flex-col items-center justify-center text-center p-8">
          <AlertCircle className="w-10 h-10 text-destructive mb-4" />
          <h3 className="text-lg font-display font-semibold text-destructive">Failed to load</h3>
          <p className="text-sm text-destructive/80 mt-1">There was a problem retrieving the student registry.</p>
        </CardContent>
      </Card>
    );
  }

  // Display alphabetically with sequential numbering (reports still rank by score internally).
  const studentsWithPos = [...(students || [])]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
    .map((s, i) => ({ ...s, position: i + 1 }));
  const classCtx = selectedClass || "Basic 7";

  return (
    <Card className="glass-card border-none sm:border-solid h-full flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-xl sm:text-2xl">Academic Registry — {classCtx}</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Use <span className="font-semibold text-primary">Save All</span> to commit changes across the whole class.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant={dirtyCount > 0 ? "default" : "outline"}
              size="sm"
              onClick={handleSaveAll}
              disabled={dirtyCount === 0 || savingAll}
              className={`gap-2 shadow-lg text-xs sm:text-sm relative ${dirtyCount > 0 ? "animate-pulse" : ""}`}
              data-testid="button-save-all"
              title={dirtyCount > 0 ? `Save all ${dirtyCount} unsaved row(s)` : "All changes saved"}
            >
              {savingAll ? <Loader2 className="w-4 h-4 shrink-0 animate-spin" /> : <Save className="w-4 h-4 shrink-0" />}
              <span>{savingAll ? "Saving..." : "Save All"}</span>
              {dirtyCount > 0 && (
                <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold leading-none">
                  {dirtyCount}
                </span>
              )}
            </Button>
            {students && students.length > 0 && (
              <Button
                variant="default"
                size="sm"
                onClick={async () => {
                  await generateWordReports();
                  await generateSummarySheet();
                }}
                className="gap-2 shadow-lg text-xs sm:text-sm"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                Print All Reports
              </Button>
            )}
            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground font-bold text-sm shrink-0">
              {students?.length || 0}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden px-2 sm:px-4">

        {/* ── Score mode toggle ── */}
        <div className="flex items-center gap-2 mb-3">
          <button
            onClick={() => setScoreMode("class")}
            data-testid="tab-class-scores"
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all duration-200 ${
              scoreMode === "class"
                ? "bg-blue-600 text-white border-blue-600 shadow-md"
                : "bg-background text-foreground border-border hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/20"
            }`}
          >
            📝  Class Scores
          </button>
          <button
            onClick={() => setScoreMode("exam")}
            data-testid="tab-exam-scores"
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all duration-200 ${
              scoreMode === "exam"
                ? "bg-orange-500 text-white border-orange-500 shadow-md"
                : "bg-background text-foreground border-border hover:border-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/20"
            }`}
          >
            📋  Exam Scores
          </button>
        </div>

        <div className="rounded-2xl border border-border/40 overflow-auto bg-background/50 max-h-[65vh]">
          <table className="w-full text-xs border-collapse table-fixed" data-testid="table-spreadsheet">
            <colgroup>
              <col className="w-[28px]" />
              <col className="w-[130px] sm:w-[150px]" />
              {SUBJECT_DEFS.map((s) => <col key={s.short} className="w-[88px]" />)}
              <col className="w-[46px]" />
              <col className="w-[52px]" />
            </colgroup>
            <thead className="sticky top-0 z-30 bg-muted shadow-[0_2px_4px_rgba(0,0,0,0.08)]">
              <tr>
                <th className="px-1 py-2 text-center font-bold bg-muted sticky left-0 z-40">#</th>
                <th className="px-2 py-2 text-left font-bold bg-muted sticky left-[28px] z-40 shadow-[2px_0_3px_rgba(0,0,0,0.06)]">Student Name</th>
                {SUBJECT_DEFS.map(s => (
                  <th key={s.short} className={`px-1 py-2 text-center font-bold border-l border-border/30 ${scoreMode === "class" ? "bg-blue-50 dark:bg-blue-950/20" : "bg-orange-50 dark:bg-orange-950/20"}`} title={s.full}>
                    <div className={`text-[11px] leading-none font-extrabold ${scoreMode === "class" ? "text-blue-700 dark:text-blue-400" : "text-orange-600 dark:text-orange-400"}`}>{s.short}</div>
                    <div className={`text-[8px] font-semibold leading-tight mt-0.5 ${scoreMode === "class" ? "text-blue-500" : "text-orange-500"}`}>{scoreMode === "class" ? "Class" : "Exam"}</div>
                  </th>
                ))}
                <th className="px-1 py-2 text-center font-bold bg-primary/10 border-l border-border/30">Avg</th>
                <th className="px-1 py-2 text-center font-bold border-l border-border/30 bg-muted">Act</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {studentsWithPos.map((student) => (
                  <EditableRow
                    key={student.id}
                    student={student}
                    position={student.position}
                    classCtx={classCtx}
                    onDelete={() => deleteStudent.mutate(student.id)}
                    registerSaver={registerSaver}
                    scoreMode={scoreMode}
                  />
                ))}
              </AnimatePresence>
              <NewRow classCtx={classCtx} />
            </tbody>
          </table>
        </div>

        {!students?.length && (
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground py-4">
            <Users className="w-4 h-4" />
            <span>No students yet for {classCtx}. Use the row below to add the first one.</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ════════════════════════════════════════════════════════════
// EDITABLE ROW — one per existing student
// ════════════════════════════════════════════════════════════
interface EditableRowProps {
  student: any;
  position: number;
  classCtx: string;
  onDelete: () => void;
  registerSaver: (id: number, saver: (() => Promise<void>) | null) => void;
  scoreMode: "class" | "exam";
}

function EditableRow({ student, position, classCtx, onDelete, registerSaver, scoreMode }: EditableRowProps) {
  const update = useUpdateStudent();
  const [name, setName] = useState<string>(student.name);
  const [subjects, setSubjects] = useState<Subject[]>(student.subjects);
  const [dirty, setDirty] = useState(false);

  const studentKey = `${student.id}-${student.name}-${JSON.stringify(student.subjects)}`;
  useEffect(() => {
    setName(student.name);
    setSubjects(student.subjects);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentKey]);

  const updateSubject = (i: number, field: "classScore" | "examScore", val: string) => {
    const num = val === "" ? 0 : Math.max(0, Math.min(100, Number(val) || 0));
    setSubjects(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: num } : s));
    setDirty(true);
  };

  const stats = useMemo(() => {
    const scored = subjects.filter(s => !(s.classScore === 0 && s.examScore === 0));
    const total = scored.reduce((sum, s) => sum + calcFinal(s.classScore, s.examScore), 0);
    const avg = scored.length ? Math.round(total / scored.length) : 0;
    return { total, avg };
  }, [subjects]);

  // Latest-state ref so the registered saver always reads fresh values
  const stateRef = useRef({ name, subjects });
  stateRef.current = { name, subjects };

  // Register / deregister this row's saver with the parent based on dirty state
  useEffect(() => {
    if (!dirty) {
      registerSaver(student.id, null);
      return;
    }
    registerSaver(student.id, () => new Promise<void>((resolve, reject) => {
      const { name: liveName, subjects: liveSubjects } = stateRef.current;
      if (!liveName.trim()) { resolve(); return; }
      update.mutate(
        { id: student.id, data: { name: liveName.trim(), class: classCtx, subjects: buildSubjectsForSave(liveSubjects) }, silent: true },
        { onSuccess: () => { setDirty(false); resolve(); }, onError: (e) => reject(e) }
      );
    }));
    return () => registerSaver(student.id, null);
  }, [dirty, student.id, classCtx, registerSaver, update]);

  const eraseScores = () => {
    const hasAnyScore = subjects.some(s => s.classScore !== 0 || s.examScore !== 0);
    if (!hasAnyScore) return;
    if (!confirm(`Clear all scores for "${name}"?\n\nThe student will remain in the register, but every Class and Exam score across all subjects will be reset to blank.`)) return;
    const cleared = blankSubjects().map((bs, i) => ({ ...bs, name: subjects[i]?.name || bs.name }));
    setSubjects(cleared);
    update.mutate(
      { id: student.id, data: { name: name.trim() || student.name, class: classCtx, subjects: buildSubjectsForSave(cleared) } },
      { onSuccess: () => setDirty(false) }
    );
  };

  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`border-t border-border/40 hover:bg-muted/10 transition-colors ${dirty ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}`}
      data-testid={`row-student-${student.id}`}
    >
      <td className={`px-1 py-1 text-center font-bold text-primary text-xs sticky left-0 z-10 ${dirty ? "bg-amber-50 dark:bg-amber-950/40" : "bg-background"}`}>{position}</td>
      <td className={`px-1.5 py-1 sticky left-[28px] z-10 shadow-[2px_0_3px_rgba(0,0,0,0.06)] ${dirty ? "bg-amber-50 dark:bg-amber-950/40" : "bg-background"}`}>
        <Input
          value={name}
          onChange={(e) => { setName(e.target.value); setDirty(true); }}
          className="h-7 text-xs px-2"
          data-testid={`input-name-${student.id}`}
        />
      </td>
      {subjects.map((s, i) => {
        const final = calcFinal(s.classScore, s.examScore);
        const isClass = scoreMode === "class";
        const value = isClass ? (s.classScore || "") : (s.examScore || "");
        const field = isClass ? "classScore" : "examScore";
        return (
          <td key={i} className="px-1 py-1.5 align-middle border-l border-border/20">
            <div className="flex flex-col items-stretch gap-1">
              <Input
                type="number" min="0" max={isClass ? 30 : 100}
                value={value}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isClass && Number(val) > 30) return;
                  updateSubject(i, field, val);
                }}
                className={`h-8 px-1 text-center text-sm w-full font-semibold border-2 ${isClass ? "focus:border-blue-400" : "focus:border-orange-400"}`}
                placeholder={isClass ? "/30" : "/100"}
                data-testid={`input-${field}-${student.id}-${i}`}
              />
              <div className={`text-center text-[10px] font-bold leading-none py-0.5 rounded ${final === 0 ? "text-muted-foreground" : "text-primary bg-primary/10"}`}>
                {final === 0 ? "—" : `= ${final}`}
              </div>
            </div>
          </td>
        );
      })}
      <td className={`px-1 py-1 text-center font-mono font-bold text-xs border-l border-border/20 ${dirty ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" : "text-primary bg-primary/5"}`} title={dirty ? "Unsaved changes — click Save All above" : ""}>
        {dirty ? "●" : (stats.avg || "—")}
      </td>
      <td className="px-1 py-1 border-l border-border/20">
        <div className="flex items-center justify-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
            onClick={eraseScores}
            disabled={update.isPending}
            data-testid={`button-erase-${student.id}`}
            title="Clear all scores (keep student)"
          >
            <Eraser className="w-3 h-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 hover:text-destructive"
            onClick={onDelete}
            data-testid={`button-delete-${student.id}`}
            title="Delete student"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </td>
    </motion.tr>
  );
}

// ════════════════════════════════════════════════════════════
// NEW ROW — always at the bottom, type a name and click +
// ════════════════════════════════════════════════════════════
function NewRow({ classCtx }: { classCtx: string }) {
  const create = useCreateStudent();
  const [name, setName] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>(blankSubjects);
  const nameRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setName("");
    setSubjects(blankSubjects());
    // Refocus name input so the user can immediately type the next student
    setTimeout(() => nameRef.current?.focus(), 0);
  };

  const updateSubject = (i: number, field: "classScore" | "examScore", val: string) => {
    const num = val === "" ? 0 : Math.max(0, Math.min(100, Number(val) || 0));
    setSubjects(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: num } : s));
  };

  const add = () => {
    if (!name.trim()) return;
    create.mutate(
      { name: name.trim(), class: classCtx, subjects: buildSubjectsForSave(subjects) },
      { onSuccess: () => reset() }
    );
  };

  return (
    <tr className="border-t-2 border-primary/40" data-testid="row-new-student">
      <td className="px-1 py-1.5 text-center sticky left-0 z-10 bg-[hsl(var(--primary)/0.06)] border-t-2 border-primary/40">
        <Plus className="w-3.5 h-3.5 text-primary mx-auto" />
      </td>
      <td className="px-1.5 py-1.5 sticky left-[28px] z-10 bg-[hsl(var(--primary)/0.06)] border-t-2 border-primary/40 shadow-[2px_0_3px_rgba(0,0,0,0.06)]">
        <div className="flex gap-1">
          <Input
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            placeholder="Type name + Enter…"
            autoFocus
            className="h-8 text-xs px-2 font-semibold border-primary/40 focus-visible:ring-primary"
            data-testid="input-new-name"
          />
          <Button
            variant="default"
            size="sm"
            className="h-8 px-2 shrink-0"
            onClick={add}
            disabled={create.isPending || !name.trim()}
            data-testid="button-add-student"
            title="Add student (or press Enter)"
          >
            {create.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </td>
      {subjects.map((s, i) => {
        const final = calcFinal(s.classScore, s.examScore);
        return (
          <td key={i} className="px-0.5 py-1 align-middle border-l border-border/20">
            <div className="flex flex-col items-stretch gap-0.5">
              <div className="flex gap-0.5">
                <Input
                  type="number" min="0" max="100"
                  value={s.classScore || ""}
                  onChange={(e) => updateSubject(i, "classScore", e.target.value)}
                  className="h-6 px-0 text-center text-[11px] w-full min-w-0"
                  placeholder="—"
                />
                <Input
                  type="number" min="0" max="100"
                  value={s.examScore || ""}
                  onChange={(e) => updateSubject(i, "examScore", e.target.value)}
                  className="h-6 px-0 text-center text-[11px] w-full min-w-0"
                  placeholder="—"
                />
              </div>
              <div className={`text-center text-[10px] font-bold leading-none py-0.5 rounded ${final === 0 ? "text-muted-foreground" : "text-primary bg-primary/10"}`}>
                {final === 0 ? "—" : final}
              </div>
            </div>
          </td>
        );
      })}
      <td className="px-1 py-1 text-center text-muted-foreground bg-primary/5 border-l border-border/20">—</td>
      <td className="px-1 py-1 border-l border-border/20">
        <Button
          variant="default"
          size="icon"
          className="h-6 w-full"
          onClick={add}
          disabled={create.isPending || !name.trim()}
          data-testid="button-add-student"
          title="Add student"
        >
          {create.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
        </Button>
      </td>
    </tr>
  );
}
