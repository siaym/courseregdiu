"use client";

import * as React from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Calendar,
  Clock,
  Printer,
  MapPin,
  User,
  BookOpen,
  ArrowRight,
} from "lucide-react";
import type { StudentRegisteredCourseItem } from "@/lib/student/student-data-service";
import type { RegistrationStatus } from "@/types/database";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"] as const;
const TIME_SLOTS = [
  { start: "08:30", end: "10:00", label: "08:30 – 10:00 AM" },
  { start: "10:00", end: "11:30", label: "10:00 – 11:30 AM" },
  { start: "11:30", end: "13:00", label: "11:30 – 01:00 PM" },
  { start: "13:00", end: "14:30", label: "01:00 – 02:30 PM" },
  { start: "14:30", end: "16:00", label: "02:30 – 04:00 PM" },
  { start: "16:00", end: "17:30", label: "04:00 – 05:30 PM" },
];

const COURSE_COLORS = [
  "bg-emerald-950/80 text-emerald-200 border-emerald-800/80",
  "bg-sky-950/80 text-sky-200 border-sky-800/80",
  "bg-amber-950/80 text-amber-200 border-amber-800/80",
  "bg-purple-950/80 text-purple-200 border-purple-800/80",
  "bg-rose-950/80 text-rose-200 border-rose-800/80",
];

interface WeeklyScheduleViewProps {
  semesterLabel: string;
  registrationStatus: RegistrationStatus | null;
  courses: StudentRegisteredCourseItem[];
}

export function WeeklyScheduleView({
  semesterLabel,
  registrationStatus,
  courses,
}: WeeklyScheduleViewProps) {
  const [selectedClass, setSelectedClass] = React.useState<StudentRegisteredCourseItem | null>(null);

  const colorMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    let idx = 0;
    courses.forEach((c) => {
      if (!map[c.courseCode]) {
        map[c.courseCode] = COURSE_COLORS[idx % COURSE_COLORS.length];
        idx++;
      }
    });
    return map;
  }, [courses]);

  const getClassesForSlot = (day: string, slotStart: string, slotEnd: string) => {
    return courses.filter((c) =>
      c.schedule.some((s) => s.day === day && s.start_time <= slotStart && s.end_time >= slotEnd)
    );
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2 text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#1c263c]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Calendar className="h-7 w-7 text-[#008764]" />
            <span>Weekly Class Timetable</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#8e9db2] mt-1">
            {semesterLabel} • {courses.length} Registered Course{courses.length === 1 ? "" : "s"}
            {registrationStatus ? ` • Status: ${registrationStatus.replace("_", " ")}` : ""}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          className="border-[#1c263c] bg-[#121827] hover:bg-[#172136] text-slate-200 text-xs self-start sm:self-auto cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5 mr-1.5" />
          Print Timetable
        </Button>
      </div>

      {courses.length === 0 ? (
        <Card className="border-[#1c263c] bg-[#121827] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#172136] border border-[#263552] flex items-center justify-center">
            <BookOpen className="h-7 w-7 text-sky-400" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-white">No Scheduled Classes Yet</h2>
            <p className="text-xs text-[#8e9db2] leading-relaxed">
              Your weekly timetable will automatically populate once you select or submit courses
              for {semesterLabel}.
            </p>
          </div>
          <div className="pt-1">
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008764] hover:bg-[#007153] text-white text-xs font-semibold transition-colors"
            >
              <span>Browse Courses</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="border-[#1c263c] bg-[#121827] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#0b0f19] border-b border-[#1c263c] text-[#8e9db2] uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-3 text-left font-semibold w-40 border-r border-[#1c263c]">
                    Time Slot
                  </th>
                  {DAYS.map((day) => (
                    <th key={day} className="py-3.5 px-2 text-center font-semibold">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c263c]">
                {TIME_SLOTS.map((slot) => (
                  <tr key={slot.start} className="hover:bg-[#172136]/20 transition-colors">
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300 border-r border-[#1c263c] bg-[#0b0f19]/60 whitespace-nowrap">
                      {slot.label}
                    </td>
                    {DAYS.map((day) => {
                      const matched = getClassesForSlot(day, slot.start, slot.end);
                      return (
                        <td key={day} className="p-1.5 align-top min-w-[115px] h-20">
                          {matched.map((cls) => (
                            <button
                              key={cls.itemId}
                              type="button"
                              onClick={() => setSelectedClass(cls)}
                              className={`w-full text-left p-2 rounded-xl border transition-all hover:brightness-110 cursor-pointer mb-1 ${
                                colorMap[cls.courseCode] || COURSE_COLORS[0]
                              }`}
                            >
                              <div className="font-mono font-bold text-[11px]">{cls.courseCode}</div>
                              <div className="text-[11px] font-medium truncate opacity-90">
                                Sec {cls.sectionName}
                              </div>
                              {cls.room && (
                                <div className="text-[10px] opacity-75 font-mono truncate">
                                  {cls.room}
                                </div>
                              )}
                            </button>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Class Details Dialog */}
      <Dialog open={Boolean(selectedClass)} onClose={() => setSelectedClass(null)}>
        <DialogContent className="bg-[#121827] border-[#1c263c] text-slate-100 max-w-md">
          {selectedClass && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
                  <span className="font-mono text-emerald-400">{selectedClass.courseCode}</span>
                  <span>—</span>
                  <span>{selectedClass.courseTitle}</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-[#8e9db2]">
                  Section {selectedClass.sectionName} • {selectedClass.credits.toFixed(1)} Credits
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 text-xs pt-2">
                <div className="flex items-center gap-2 text-slate-300">
                  <User className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    Instructor:{" "}
                    <strong className="text-white">
                      {selectedClass.instructorName || "Department Assigned"}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-300">
                  <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    Room:{" "}
                    <strong className="text-white font-mono">
                      {selectedClass.room || "TBA"}
                    </strong>
                  </span>
                </div>
                <div className="flex items-start gap-2 text-slate-300">
                  <Clock className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    {selectedClass.schedule.map((s, i) => (
                      <div key={i} className="font-mono">
                        {s.day}: {s.start_time} – {s.end_time}
                        {s.room ? ` (${s.room})` : ""}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedClass(null)}
                  className="border-[#1c263c] bg-[#172136] text-white hover:bg-[#1e293b] text-xs cursor-pointer"
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
