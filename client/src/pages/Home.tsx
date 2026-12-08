import { StudentList } from "@/components/StudentList";
import { SchoolSettingsForm } from "@/components/SchoolSettingsForm";
import { motion } from "framer-motion";
import { useState } from "react";

const CLASSES = ["Basic 7", "Basic 8", "Basic 9"] as const;
type ClassName = typeof CLASSES[number];

export default function Home() {
  const [selectedClass, setSelectedClass] = useState<ClassName>("Basic 7");
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background pt-6 pb-16 px-3 sm:px-6 lg:px-8 flex flex-col items-center">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-7xl mb-4 sm:mb-6 text-center"
      >
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
          Student Grade Manager
        </h1>
        <p className="mt-2 text-sm sm:text-base md:text-lg text-muted-foreground max-w-2xl mx-auto">
          Enter scores directly in the table. Reports calculate and rank automatically.
        </p>
      </motion.div>

      {/* Class Selector + Settings toggle */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="w-full max-w-7xl mb-4"
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-sm font-medium text-muted-foreground mr-1 hidden sm:inline">Class:</span>
            {CLASSES.map((cls) => (
              <button
                key={cls}
                data-testid={`tab-class-${cls.replace(" ", "-").toLowerCase()}`}
                onClick={() => setSelectedClass(cls)}
                className={`
                  px-5 py-2.5 rounded-xl text-sm sm:text-base font-semibold transition-all duration-200 border-2
                  ${selectedClass === cls
                    ? "bg-primary text-primary-foreground border-primary shadow-md scale-105"
                    : "bg-background text-foreground border-border hover:border-primary/50 hover:bg-primary/5"
                  }
                `}
              >
                {cls}
              </button>
            ))}
          </div>
          <button
            data-testid="button-toggle-settings"
            onClick={() => setSettingsOpen((v) => !v)}
            className="text-sm font-medium px-4 py-2 rounded-xl border-2 border-border hover:border-primary/50 hover:bg-primary/5 transition-all"
          >
            {settingsOpen ? "Hide School Settings" : "School Settings"}
          </button>
        </div>
      </motion.div>

      {/* Optional Settings panel */}
      {settingsOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="w-full max-w-7xl mb-6"
        >
          <SchoolSettingsForm />
        </motion.div>
      )}

      {/* Spreadsheet — full width */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="w-full max-w-7xl"
      >
        <StudentList selectedClass={selectedClass} />
      </motion.div>

    </div>
  );
}
