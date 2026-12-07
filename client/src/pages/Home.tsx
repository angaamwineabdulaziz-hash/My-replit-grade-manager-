import { StudentForm } from "@/components/StudentForm";
import { StudentList } from "@/components/StudentList";
import { SchoolSettingsForm } from "@/components/SchoolSettingsForm";
import { motion } from "framer-motion";
import { useState } from "react";
import type { Student } from "@shared/schema";

export default function Home() {
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background pt-12 pb-24 px-4 sm:px-6 lg:px-8 flex flex-col items-center">
      
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-5xl mb-10 text-center md:text-left"
      >
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
          Student Grade Manager
        </h1>
        <p className="mt-3 text-base md:text-lg text-muted-foreground max-w-2xl">
          Complete predefined subject entries to generate professional BECE Word report cards.
        </p>
      </motion.div>

      {/* Main Grid */}
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-6 lg:gap-8 items-start">
        
        {/* Left Column: Settings & Form */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="space-y-6"
        >
          <SchoolSettingsForm />
          <StudentForm 
            editingStudent={editingStudent} 
            onCancelEdit={() => setEditingStudent(null)} 
          />
        </motion.div>

        {/* Right Column: List */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="min-h-[500px]"
        >
          <StudentList onEditStudent={setEditingStudent} />
        </motion.div>

      </div>
    </div>
  );
}
