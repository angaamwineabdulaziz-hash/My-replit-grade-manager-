import { useStudents, useDeleteStudent, useSchoolSettings } from "@/hooks/use-students";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Trash2, Users, AlertCircle, FileDown, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { Document, Packer, Paragraph, TextRun, Table as DocxTable, TableRow as DocxTableRow, TableCell as DocxTableCell, AlignmentType, WidthType, BorderStyle, VerticalAlign, ImageRun, ShadingType, Header, Footer, PageOrientation, Margins } from "docx";
import { saveAs } from "file-saver";

interface StudentListProps {
  onEditStudent: (student: any) => void;
}

export function StudentList({ onEditStudent }: StudentListProps) {
  const { data: students, isLoading, isError } = useStudents();
  const { data: settings } = useSchoolSettings();
  const deleteStudent = useDeleteStudent();

  const generateWordReports = async () => {
    if (!students || students.length === 0) return;

    const sortedStudents = [...students].sort((a, b) => Number(b.averageScore) - Number(a.averageScore));
    
    let lastAvg = -1;
    let lastPos = 0;
    const studentsWithPos = sortedStudents.map((s, i) => {
      const currentAvg = Number(s.averageScore);
      if (currentAvg !== lastAvg) {
        lastPos = i + 1;
      }
      lastAvg = currentAvg;
      return { ...s, position: lastPos };
    });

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
      return coreScores.reduce((a, b) => a + b, 0) + electives.reduce((a, b) => a + b, 0);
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

    const subjectPosMap = calculateSubjectPositions(studentsWithPos);

    for (const student of studentsWithPos) {
      const beceScore = calculateBECE(student.subjects);
      
      let logoImage: ImageRun | null = null;
      if (settings?.logo) {
        try {
          const base64Data = settings.logo.split(',')[1];
          const binaryString = atob(base64Data);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          logoImage = new ImageRun({
            data: bytes,
            transformation: { width: 80, height: 80 },
          });
        } catch (e) {
          console.error("Failed to process logo", e);
        }
      }

      const tableRows = [
        new DocxTableRow({
          children: [
            "Subject Name", "Class (30%)", "Exam (70%)", "Final Score", "Grade", "Pos", "Remark"
          ].map(text => new DocxTableCell({
            children: [new Paragraph({ children: [new TextRun({ text, bold: true, size: 18 })], alignment: AlignmentType.CENTER })],
            shading: { fill: "E0F2F1", type: ShadingType.CLEAR },
            verticalAlign: VerticalAlign.CENTER,
          })),
        }),
        ...student.subjects.map((s, idx) => {
          const isBlank = s.grade === "—";
          return new DocxTableRow({
            children: [
              s.name, 
              isBlank ? "—" : (s.classScore * 0.3).toFixed(1), 
              isBlank ? "—" : (s.examScore * 0.7).toFixed(1), 
              isBlank ? "—" : s.finalScore.toString(),
              s.grade,
              isBlank ? "—" : subjectPosMap[s.name][student.id].toString(),
              s.remark
            ].map((text, cellIdx) => new DocxTableCell({
              children: [new Paragraph({ 
                children: [new TextRun({ text, size: 18 })], 
                alignment: cellIdx === 0 || cellIdx === 6 ? AlignmentType.LEFT : AlignmentType.CENTER 
              })],
              shading: idx % 2 === 0 ? { fill: "F5F5F5", type: ShadingType.CLEAR } : undefined,
            })),
          });
        }),
      ];

      const doc = new Document({
        sections: [{
          properties: {
            page: {
              margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, // 1 inch
              orientation: PageOrientation.PORTRAIT,
            },
          },
          children: [
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
                insideHorizontal: { style: BorderStyle.NONE },
                insideVertical: { style: BorderStyle.NONE },
              },
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      width: { size: 20, type: WidthType.PERCENTAGE },
                      children: logoImage ? [new Paragraph({ children: [logoImage], alignment: AlignmentType.LEFT })] : [],
                    }),
                    new DocxTableCell({
                      width: { size: 80, type: WidthType.PERCENTAGE },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({ text: settings?.schoolName || "SCHOOL NAME", bold: true, size: 36 }),
                          ],
                          alignment: AlignmentType.CENTER,
                        }),
                        new Paragraph({
                          children: [
                            new TextRun({ text: "Term Report Card", bold: true, size: 24 }),
                          ],
                          alignment: AlignmentType.CENTER,
                        }),
                        new Paragraph({
                          children: [
                            new TextRun({ text: `Academic Year: ${settings?.academicYear || "______"}`, size: 20 }),
                          ],
                          alignment: AlignmentType.CENTER,
                        }),
                        new Paragraph({
                          children: [
                            new TextRun({ text: `Term: ${settings?.term || "______"}`, size: 20 }),
                          ],
                          alignment: AlignmentType.CENTER,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new Paragraph({ text: "", spacing: { after: 400 } }),
            new Paragraph({
              children: [
                new TextRun({ text: `Student Name: ${student.name}`, bold: true }),
              ],
              spacing: { after: 200 },
            }),
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: tableRows,
            }),
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
                insideHorizontal: { style: BorderStyle.NONE },
                insideVertical: { style: BorderStyle.NONE },
              },
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      shading: { fill: "E8F5E9", type: ShadingType.CLEAR },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({ text: `Total Final Score: ${student.totalScore}`, bold: true }),
                            new TextRun({ text: `\nAverage: ${student.averageScore}`, break: 1 }),
                            new TextRun({ text: `\nTotal BECE Score (Best 6): ${beceScore}`, break: 1, bold: true }),
                            new TextRun({ text: `\nClass Position: ${student.position}`, break: 1, bold: true }),
                          ],
                          spacing: { before: 200, after: 200 },
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new Paragraph({ text: "", spacing: { before: 400, after: 400 } }),
            new DocxTable({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
                insideHorizontal: { style: BorderStyle.NONE },
                insideVertical: { style: BorderStyle.NONE },
              },
              rows: [
                new DocxTableRow({
                  children: [
                    new DocxTableCell({
                      children: [
                        new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 1 } }, children: [new TextRun("Class Teacher Signature")], spacing: { before: 100 } }),
                      ],
                    }),
                    new DocxTableCell({
                      children: [
                        new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 1 } }, children: [new TextRun("Headteacher Signature")], alignment: AlignmentType.RIGHT, spacing: { before: 100 } }),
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

  const sortedStudents = [...students].sort((a, b) => Number(b.averageScore) - Number(a.averageScore));
  let lastAvg = -1;
  let lastPos = 0;
  const studentsWithPos = sortedStudents.map((s, i) => {
    const currentAvg = Number(s.averageScore);
    if (currentAvg !== lastAvg) {
      lastPos = i + 1;
    }
    lastAvg = currentAvg;
    return { ...s, position: lastPos };
  });

  return (
    <Card className="glass-card border-none sm:border-solid h-full flex flex-col">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-2xl">Academic Registry</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Ranked by Average Score. Word reports use School Settings.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {students && students.length > 0 && (
              <Button 
                variant="default" 
                size="sm" 
                onClick={generateWordReports}
                className="gap-2 shadow-lg"
              >
                <FileDown className="w-4 h-4" />
                Generate All Reports (.docx)
              </Button>
            )}
            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground font-bold text-sm">
              {students?.length || 0}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        {!students?.length ? (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center text-center py-20 border border-dashed rounded-3xl bg-muted/20"
          >
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Users className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-bold">Registry Empty</h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-xs">
              Complete student entries to generate ranked report cards.
            </p>
          </motion.div>
        ) : (
          <div className="rounded-2xl border border-border/40 overflow-hidden bg-background/50">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="w-16 text-center font-bold">Pos</TableHead>
                  <TableHead className="font-bold">Student Name</TableHead>
                  <TableHead className="text-right font-bold w-24">Total</TableHead>
                  <TableHead className="text-right font-bold w-24">Average</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence initial={false}>
                  {studentsWithPos.map((student) => (
                    <motion.tr 
                      key={student.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="group transition-colors hover:bg-muted/20"
                    >
                      <TableCell className="text-center font-bold text-primary">
                        {student.position}
                      </TableCell>
                      <TableCell className="font-medium cursor-pointer hover:text-primary transition-colors" onClick={() => onEditStudent(student)}>
                        {student.name}
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {student.totalScore}
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {student.averageScore}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 hover:text-destructive"
                          onClick={() => deleteStudent.mutate(student.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
