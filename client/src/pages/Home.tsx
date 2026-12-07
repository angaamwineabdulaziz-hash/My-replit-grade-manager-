
import { useState } from "react";
import { motion } from "framer-motion";
import { StudentForm } from "@/components/StudentForm";
import { StudentList } from "@/components/StudentList";
import { SchoolSettingsForm } from "@/components/SchoolSettingsForm";
import { ScoreSheet } from "@/components/ScoreSheet";
import { Button } from "@/components/ui/button";

const CLASSES = ["Basic 7", "Basic 8", "Basic 9"] as const;
type ScoreMode = "class" | "exam" | "all";

export default function Home() {
  const [selectedClass, setSelectedClass] = useState<string>("Basic 7");
  const [scoreMode, setScoreMode] = useState<ScoreMode>("class");

  const modes: { value: ScoreMode; label: string }[] = [
    { value: "class", label: "Class Scores" },
    { value: "exam", label: "Exam Scores" },
    { value: "all", label: "All Scores" }
  ];

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.04] via-background to-background px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-[1500px] space-y-6">
        <motion.header
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-2"
        >
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Student Grade Manager
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Register students, enter assessment scores and generate professional
            Word report cards.
          </p>
        </motion.header>

        <SchoolSettingsForm />

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Class Workspace</h2>
            <p className="text-sm text-muted-foreground">
              Select a class to manage its students and academic records.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CLASSES.map(className => (
              <Button
                key={className}
                type="button"
                variant={selectedClass === className ? "default" : "outline"}
                className="h-12 text-sm sm:text-base"
                onClick={() => setSelectedClass(className)}
              >
                {className}
              </Button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border bg-card p-3 sm:p-5 space-y-4">
          <div>
            <h2 className="text-xl font-bold">{selectedClass}</h2>
            <p className="text-sm text-muted-foreground">
              Manage the class register and enter student scores below.
            </p>
          </div>

          <StudentForm className={selectedClass} />

          <div className="space-y-3">
            <div>
              <h3 className="font-semibold">Score Entry</h3>
              <p className="text-sm text-muted-foreground">
                Choose which scores you want to enter or review.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {modes.map(mode => (
                <Button
                  key={mode.value}
                  type="button"
                  size="sm"
                  variant={scoreMode === mode.value ? "default" : "outline"}
                  className="min-h-10 whitespace-normal px-2 text-xs sm:text-sm"
                  onClick={() => setScoreMode(mode.value)}
                >
                  {mode.label}
                </Button>
              ))}
            </div>

            <ScoreSheet
              className={selectedClass}
              mode={scoreMode}
            />
          </div>
        </section>

        <section>
          <StudentList className={selectedClass} />
        </section>

        <footer className="py-4 text-center text-xs text-muted-foreground">
          Student Grade Manager · Academic Records and Report Generation
        </footer>
      </div>
    </main>
  );
}
