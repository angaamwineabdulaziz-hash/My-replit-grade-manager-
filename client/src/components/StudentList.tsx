
import {
  useStudents,
  useDeleteStudent,
  useSchoolSettings
} from "@/hooks/use-students";

import {
  Card,
  CardHeader,
  CardTitle,
  CardContent
} from "@/components/ui/card";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";

import { Button } from "@/components/ui/button";

import {
  Trash2,
  Users,
  AlertCircle,
  FileDown,
  Loader2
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
  VerticalAlign,
  ImageRun,
  ShadingType,
  PageOrientation
} from "docx";

import { saveAs } from "file-saver";
import { useState } from "react";

interface StudentListProps {
  className: string;
}

function calculateBECE(subjects: any[]) {
  const cores = [
    "English Language",
    "Mathematics",
    "Integrated Science",
    "Social Studies"
  ];

  const coreScores = subjects
    .filter(s => cores.includes(s.name) && s.grade !== "—")
    .map(s => Number(s.grade));

  const electives = subjects
    .filter(s => !cores.includes(s.name) && s.grade !== "—")
    .sort((a, b) => Number(a.grade) - Number(b.grade))
    .slice(0, 2)
    .map(s => Number(s.grade));

  if (coreScores.length < 4 || electives.length < 2) {
    return "N/A";
  }

  return (
    coreScores.reduce((a, b) => a + b, 0) +
    electives.reduce((a, b) => a + b, 0)
  );
}

function rankStudents<T extends { averageScore: string | number }>(
  students: T[]
) {
  const sorted = [...students].sort(
    (a, b) => Number(b.averageScore) - Number(a.averageScore)
  );

  let previousAverage = -1;
  let position = 0;

  return sorted.map((student, index) => {
    const average = Number(student.averageScore);

    if (average !== previousAverage) {
      position = index + 1;
    }

    previousAverage = average;

    return {
      ...student,
      position
    };
  });
}

export function StudentList({ className }: StudentListProps) {
  const {
    data: students,
    isLoading,
    isError
  } = useStudents(className);

  const { data: settings } = useSchoolSettings();
  const deleteStudent = useDeleteStudent();

  const [generating, setGenerating] = useState(false);

  const generateWordReports = async () => {
    if (!students?.length || generating) return;

    setGenerating(true);

    try {
      const studentsWithPos = rankStudents(students);

      const subjectPositions: Record<
        string,
        Record<number, number>
      > = {};

      const subjectNames =
        studentsWithPos[0]?.subjects.map(s => s.name) || [];

      subjectNames.forEach(subjectName => {
        const scores = studentsWithPos
          .map(student => ({
            id: student.id,
            score:
              student.subjects.find(s => s.name === subjectName)
                ?.finalScore || 0
          }))
          .sort((a, b) => b.score - a.score);

        let previousScore = -1;
        let position = 0;

        const positions: Record<number, number> = {};

        scores.forEach((item, index) => {
          if (item.score !== previousScore) {
            position = index + 1;
          }

          previousScore = item.score;
          positions[item.id] = position;
        });

        subjectPositions[subjectName] = positions;
      });

      for (const student of studentsWithPos) {
        let logoImage: ImageRun | null = null;

        if (settings?.logo) {
          try {
            const base64Data = settings.logo.includes(",")
              ? settings.logo.split(",")[1]
              : settings.logo;

            const binaryString = atob(base64Data);
            const bytes = new Uint8Array(binaryString.length);

            for (let i = 0; i < binaryString.length; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }

            logoImage = new ImageRun({
              data: bytes,
              transformation: {
                width: 80,
                height: 80
              }
            });
          } catch (error) {
            console.error("Failed to process school logo:", error);
          }
        }

        const tableRows = [
          new DocxTableRow({
            children: [
              "Subject Name",
              "Class (/30)",
              "Exam Contribution",
              "Final Score",
              "Grade",
              "Pos",
              "Remark"
            ].map(text =>
              new DocxTableCell({
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text,
                        bold: true,
                        size: 18
                      })
                    ],
                    alignment: AlignmentType.CENTER
                  })
                ],
                shading: {
                  fill: "E0F2F1",
                  type: ShadingType.CLEAR
                },
                verticalAlign: VerticalAlign.CENTER
              })
            )
          }),

          ...student.subjects.map((subject, index) => {
            const isBlank = subject.grade === "—";

            const cells = [
              subject.name,
              isBlank
                ? "—"
                : Number(subject.classScore).toFixed(1),
              isBlank
                ? "—"
                : (Number(subject.examScore) * 0.7).toFixed(1),
              isBlank ? "—" : String(subject.finalScore),
              subject.grade,
              isBlank
                ? "—"
                : String(
                    subjectPositions[subject.name]?.[student.id] ?? "—"
                  ),
              subject.remark
            ];

            return new DocxTableRow({
              children: cells.map((value, cellIndex) =>
                new DocxTableCell({
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: String(value),
                          size: 18
                        })
                      ],
                      alignment:
                        cellIndex === 0 || cellIndex === 6
                          ? AlignmentType.LEFT
                          : AlignmentType.CENTER
                    })
                  ],
                  shading:
                    index % 2 === 0
                      ? {
                          fill: "F5F5F5",
                          type: ShadingType.CLEAR
                        }
                      : undefined
                })
              )
            });
          })
        ];

        const noBorders = {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE }
        } as const;

        const headerTable = new DocxTable({
          width: {
            size: 100,
            type: WidthType.PERCENTAGE
          },
          borders: noBorders,
          rows: [
            new DocxTableRow({
              children: [
                new DocxTableCell({
                  width: {
                    size: 20,
                    type: WidthType.PERCENTAGE
                  },
                  children: logoImage
                    ? [
                        new Paragraph({
                          children: [logoImage],
                          alignment: AlignmentType.LEFT
                        })
                      ]
                    : []
                }),

                new DocxTableCell({
                  width: {
                    size: 80,
                    type: WidthType.PERCENTAGE
                  },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: settings?.schoolName || "SCHOOL NAME",
                          bold: true,
                          size: 36
                        })
                      ],
                      alignment: AlignmentType.CENTER
                    }),

                    new Paragraph({
                      children: [
                        new TextRun({
                          text: "Term Report Card",
                          bold: true,
                          size: 24
                        })
                      ],
                      alignment: AlignmentType.CENTER
                    }),

                    new Paragraph({
                      children: [
                        new TextRun({
                          text: `Academic Year: ${settings?.academicYear || "______"}`,
                          size: 20
                        })
                      ],
                      alignment: AlignmentType.CENTER
                    }),

                    new Paragraph({
                      children: [
                        new TextRun({
                          text: `Term: ${settings?.term || "______"}`,
                          size: 20
                        })
                      ],
                      alignment: AlignmentType.CENTER
                    })
                  ]
                })
              ]
            })
          ]
        });

        const summaryTable = new DocxTable({
          width: {
            size: 100,
            type: WidthType.PERCENTAGE
          },
          borders: noBorders,
          rows: [
            new DocxTableRow({
              children: [
                new DocxTableCell({
                  shading: {
                    fill: "E8F5E9",
                    type: ShadingType.CLEAR
                  },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: `Total Final Score: ${student.totalScore}`,
                          bold: true
                        }),

                        new TextRun({
                          text: `\nAverage: ${student.averageScore}`,
                          break: 1
                        }),

                        new TextRun({
                          text: `\nTotal BECE Score (Best 6): ${calculateBECE(student.subjects)}`,
                          break: 1,
                          bold: true
                        }),

                        new TextRun({
                          text: `\nClass Position: ${student.position}`,
                          break: 1,
                          bold: true
                        })
                      ],
                      spacing: {
                        before: 200,
                        after: 200
                      }
                    })
                  ]
                })
              ]
            })
          ]
        });

        const signatureTable = new DocxTable({
          width: {
            size: 100,
            type: WidthType.PERCENTAGE
          },
          borders: noBorders,
          rows: [
            new DocxTableRow({
              children: [
                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Class Teacher Signature")
                      ],
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                }),

                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Headteacher Signature")
                      ],
                      alignment: AlignmentType.RIGHT,
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                })
              ]
            })
          ]
        });

        const doc = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1440,
                    right: 1440,
                    bottom: 1440,
                    left: 1440
                  },
                  orientation: PageOrientation.PORTRAIT
                }
              },

              children: [
                headerTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    after: 400
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Class: ${className}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  rows: tableRows
                }),

                summaryTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    before: 400,
                    after: 400
                  }
                }),

                signatureTable
              ]
            }
          ]
        });

        const blob = await Packer.toBlob(doc);

        saveAs(
          blob,
          `${student.name.replace(/\s+/g, "_")}_Report.docx`
        );

        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error("Report generation failed:", error);

      alert(
        "Report generation failed. Please check the browser or Render logs."
      );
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
          {[1, 2, 3].map(i => (
            <Skeleton
              key={i}
              className="h-14 w-full rounded-xl"
            />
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

  const studentsWithPos = rankStudents(students || []);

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

                {generating
                  ? "Generating..."
                  : "Generate Class Reports"}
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

            <h3 className="text-xl font-bold">
              No students in {className}
            </h3>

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
                  <TableHead className="w-16 text-center">
                    Pos
                  </TableHead>

                  <TableHead>Student Name</TableHead>

                  <TableHead className="w-24 text-right">
                    Total
                  </TableHead>

                  <TableHead className="w-24 text-right">
                    Average
                  </TableHead>

                  <TableHead className="w-14 text-center">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {studentsWithPos.map(student => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-bold text-primary">
                      {student.position}
                    </TableCell>

                    <TableCell className="font-medium">
                      {student.name}
                    </TableCell>

                    <TableCell className="text-right">
                      {student.totalScore}
                    </TableCell>

                    <TableCell className="text-right font-semibold">
                      {Number(student.averageScore).toFixed(2)}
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
                            `Delete ${student.name} from ${className}? This cannot be undone.`
                          );

                          if (confirmed) {
                                      new Paragraph({
                      children: [
                        new TextRun({
                          text: `Total Final Score: ${student.totalScore}`,
                          bold: true
                        }),
                        new TextRun({
                          text: `\nAverage: ${student.averageScore}`,
                          break: 1
                        }),
                        new TextRun({
                          text: `\nTotal BECE Score (Best 6): ${calculateBECE(student.subjects)}`,
                          break: 1,
                          bold: true
                        }),
                        new TextRun({
                          text: `\nClass Position: ${student.position}`,
                          break: 1,
                          bold: true
                        })
                      ],
                      spacing: {
                        before: 200,
                        after: 200
                      }
                    })
                  ]
                })
              ]
            })
          ]
        });

        const signatureTable = new DocxTable({
          width: {
            size: 100,
            type: WidthType.PERCENTAGE
          },
          borders: noBorders,
          rows: [
            new DocxTableRow({
              children: [
                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Class Teacher Signature")
                      ],
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                }),

                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Headteacher Signature")
                      ],
                      alignment: AlignmentType.RIGHT,
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                })
              ]
            })
          ]
        });

        const doc = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1440,
                    right: 1440,
                    bottom: 1440,
                    left: 1440
                  },
                  orientation: PageOrientation.PORTRAIT
                }
              },

              children: [
                headerTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    after: 400
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Class: ${className}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  rows: tableRows
                }),

                summaryTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    before: 400,
                    after: 400
                  }
                }),

                signatureTable
              ]
            }
          ]
        });

        const blob = await Packer.toBlob(doc);

        saveAs(
          blob,
          `${student.name.replace(/\s+/g, "_")}_Report.docx`
        );

        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error("Report generation failed:", error);
      alert(
        "Report generation failed. Please check the browser or Render logs."
      );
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
          {[1, 2, 3].map(i => (
            <Skeleton
              key={i}
              className="h-14 w-full rounded-xl"
            />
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

  const studentsWithPos = rankStudents(students || []);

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

                {generating
                  ? "Generating..."
                  : "Generate Class Reports"}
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

            <h3 className="text-xl font-bold">
              No students in {className}
            </h3>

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
                  <TableHead className="w-16 text-center">
                    Pos
                  </TableHead>

                  <TableHead>Student Name</TableHead>

                  <TableHead className="w-24 text-right">
                    Total
                  </TableHead>

                  <TableHead className="w-24 text-right">
                    Average
                  </TableHead>

                  <TableHead className="w-14 text-center">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {studentsWithPos.map(student => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-bold text-primary">
                      {student.position}
                    </TableCell>

                    <TableCell className="font-medium">
                      {student.name}
                    </TableCell>

                    <TableCell className="text-right">
                      {student.totalScore}
                    </TableCell>

                    <TableCell className="text-right font-semibold">
                      {Number(student.averageScore).toFixed(2)}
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
                            `Delete ${student.name} from ${className}? This cannot be undone.`
                          );

                          if (confirmed) {
                            deleteStudent.mutate(student.id);         children: [
                        new TextRun({
                          text: `Total Final Score: ${student.totalScore}`,
                          bold: true
                        }),
                        new TextRun({
                          text: `\nAverage: ${student.averageScore}`,
                          break: 1
                        }),
                        new TextRun({
                          text: `\nTotal BECE Score (Best 6): ${calculateBECE(student.subjects)}`,
                          break: 1,
                          bold: true
                        }),
                        new TextRun({
  text: `\nClass Position: ${student.position}`,
  break: 1,
  bold: true
})
],
spacing: {
  before: 200,
  after: 200
},
})
                  ]
                })
              ]
            })
          ]
        });

        const signatureTable = new DocxTable({
          width: {
            size: 100,
            type: WidthType.PERCENTAGE
          },
          borders: noBorders,
          rows: [
            new DocxTableRow({
              children: [
                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Class Teacher Signature")
                      ],
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                }),

                new DocxTableCell({
                  children: [
                    new Paragraph({
                      border: {
                        top: {
                          style: BorderStyle.SINGLE,
                          size: 1
                        }
                      },
                      children: [
                        new TextRun("Headteacher Signature")
                      ],
                      alignment: AlignmentType.RIGHT,
                      spacing: {
                        before: 100
                      }
                    })
                  ]
                })
              ]
            })
          ]
        });

        const doc = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1440,
                    right: 1440,
                    bottom: 1440,
                    left: 1440
                  },
                  orientation: PageOrientation.PORTRAIT
                }
              },

              children: [
                headerTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    after: 400
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Class: ${className}`,
                      bold: true
                    })
                  ],
                  spacing: {
                    after: 200
                  }
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  rows: tableRows
                }),

                summaryTable,

                new Paragraph({
                  text: "",
                  spacing: {
                    before: 400,
                    after: 400
                  }
                }),

                signatureTable
              ]
            }
          ]
        });

        const blob = await Packer.toBlob(doc);

        saveAs(
          blob,
          `${student.name.replace(/\s+/g, "_")}_Report.docx`
        );

        // Give the browser a moment between downloads.
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error("Report generation failed:", error);
      alert("Report generation failed. Please check the browser or Render logs.");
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
          {[1, 2, 3].map(i => (
            <Skeleton
              key={i}
              className="h-14 w-full rounded-xl"
            />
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

  const studentsWithPos = rankStudents(students || []);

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

                {generating
                  ? "Generating..."
                  : "Generate Class Reports"}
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

            <h3 className="text-xl font-bold">
              No students in {className}
            </h3>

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
                  <TableHead className="w-16 text-center">
                    Pos
                  </TableHead>

                  <TableHead>Student Name</TableHead>

                  <TableHead className="w-24 text-right">
                    Total
                  </TableHead>

                  <TableHead className="w-24 text-right">
                    Average
                  </TableHead>

                  <TableHead className="w-14 text-center">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {studentsWithPos.map(student => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-bold text-primary">
                      {student.position}
                    </TableCell>

                    <TableCell className="font-medium">
                      {student.name}
                    </TableCell>

                    <TableCell className="text-right">
                      {student.totalScore}
                    </TableCell>

                    <TableCell className="text-right font-semibold">
                      {Number(student.averageScore).toFixed(2)}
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
                            `Delete ${student.name} from ${className}? This cannot be undone.`
                          );

                          if (confirmed) {
                            deleteStudent.mutate(student.id);
                                         }}
                  }
                }),

                new Paragraph({
                  text: "",
                  spacing: { after: 400 }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Student Name: ${student.name}`,
                      bold: true
                    })
                  ],
                  spacing: { after: 200 }
                }),

                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Class: ${className}`,
                      bold: true
                    })
                  ],
                  spacing: { after: 200 }
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  rows: tableRows
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE },
                    insideHorizontal: { style: BorderStyle.NONE },
                    insideVertical: { style: BorderStyle.NONE }
                  },
                  rows: [
                    new DocxTableRow({
                      children: [
                        new DocxTableCell({
                          shading: {
                            fill: "E8F5E9",
                            type: ShadingType.CLEAR
                          },
                          children: [
                            new Paragraph({
                              children: [
                                new TextRun({
                                  text: `Total Final Score: ${student.totalScore}`,
                                  bold: true
                                }),
                                new TextRun({
                                  text: `\nAverage: ${student.averageScore}`,
                                  break: 1
                                }),
                                new TextRun({
                                  text: `\nTotal BECE Score (Best 6): ${beceScore}`,
                                  break: 1,
                                  bold: true
                                }),
                                new TextRun({
                                  text: `\nClass Position: ${student.position}`,
                                  break: 1,
                                  bold: true
                                })
                              ],
                              spacing: {
                                before: 200,
                                after: 200
                              }
                            })
                          ]
                        })
                      ]
                    })
                  ]
                }),

                new Paragraph({
                  text: "",
                  spacing: {
                    before: 400,
                    after: 400
                  }
                }),

                new DocxTable({
                  width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                  },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE },
                    insideHorizontal: { style: BorderStyle.NONE },
                    insideVertical: { style: BorderStyle.NONE }
                  },
                  rows: [
                    new DocxTableRow({
                      children: [
                        new DocxTableCell({
                          children: [
                            new Paragraph({
                              border: {
                                top: {
                                  style: BorderStyle.SINGLE,
                                  size: 1
                                }
                              },
                              children: [
                                new TextRun("Class Teacher Signature")
                              ],
                              spacing: { before: 100 }
                            })
                          ]
                        }),

                        new DocxTableCell({
                          children: [
                            new Paragraph({
                              border: {
                                top: {
                                  style: BorderStyle.SINGLE,
                                  size: 1
                                }
                              },
                              children: [
                                new TextRun("Headteacher Signature")
                              ],
                              alignment: AlignmentType.RIGHT,
                              spacing: { before: 100 }
                            })
                          ]
                        })
                      ]
                    })
                  ]
                })
              ]
            }
          ]
        });

        const blob = await Packer.toBlob(doc);

        saveAs(
          blob,
          `${student.name.replace(/\s+/g, "_")}_Report.docx`
        );
      }
    } catch (error) {
      console.error("Report generation failed:", error);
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
          {[1, 2, 3].map(i => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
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

  const sortedStudents = [...(students || [])].sort(
    (a, b) => Number(b.averageScore) - Number(a.averageScore)
  );

  let lastAvg = -1;
  let lastPos = 0;

  const studentsWithPos = sortedStudents.map((student, index) => {
    const average = Number(student.averageScore);

    if (average !== lastAvg) {
      lastPos = index + 1;
    }

    lastAvg = average;

    return { ...student, position: lastPos };
  });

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
                  <TableHead className="w-14" />
                </TableRow>
              </TableHeader>

              <TableBody>
                {studentsWithPos.map(student => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-bold text-primary">
                      {student.position}
                    </TableCell>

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
