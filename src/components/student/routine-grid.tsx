"use client";

import * as React from "react";
import { AlertTriangle, Calendar, Clock } from "lucide-react";
import type { ScheduleSlot } from "@/types/database";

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

export interface RoutineGridItem {
  id: string;
  courseCode: string;
  courseTitle: string;
  sectionName: string;
  room?: string | null;
  schedule: ScheduleSlot[];
}

interface RoutineGridProps {
  items: RoutineGridItem[];
  compact?: boolean;
}

export function RoutineGrid({ items, compact = false }: RoutineGridProps) {
  const colorMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    let idx = 0;
    items.forEach((item) => {
      if (!map[item.courseCode]) {
        map[item.courseCode] = COURSE_COLORS[idx % COURSE_COLORS.length];
        idx++;
      }
    });
    return map;
  }, [items]);

  const getClassesForSlot = (day: string, slotStart: string, slotEnd: string) => {
    return items.filter((item) =>
      item.schedule.some((s) => s.day === day && s.start_time < slotEnd && s.end_time > slotStart)
    );
  };

  const hasAnySchedule = items.some((it) => it.schedule && it.schedule.length > 0);

  const clashCount = React.useMemo(() => {
    let clashes = 0;
    for (const day of DAYS) {
      for (const slot of TIME_SLOTS) {
        const matched = items.filter((item) =>
          item.schedule.some((s) => s.day === day && s.start_time < slot.end && s.end_time > slot.start)
        );
        if (matched.length > 1) clashes++;
      }
    }
    return clashes;
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="p-6 text-center rounded-xl bg-[#0b0f19] border border-[#1c263c] text-xs text-[#8e9db2]">
        Select courses below to preview your weekly class routine.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-200 font-semibold">
          <Calendar className="h-4 w-4 text-emerald-400" />
          <span>Weekly Class Routine ({items.length} Courses)</span>
        </div>
        {clashCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-950/60 border border-rose-800 text-rose-300 text-[11px] font-medium">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{clashCount} Time Conflict{clashCount > 1 ? "s" : ""} Detected</span>
          </span>
        ) : hasAnySchedule ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-[11px] font-medium">
            <Clock className="h-3.5 w-3.5" />
            <span>Clash-Free Routine</span>
          </span>
        ) : (
          <span className="text-[11px] text-[#8e9db2]">
            Class timings will appear once section schedules are published
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#1c263c] bg-[#0b0f19]">
        <table className="w-full text-xs border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-[#121827] border-b border-[#1c263c] text-[#8e9db2] uppercase tracking-wider text-[10px]">
              <th className="py-2.5 px-3 text-left font-semibold w-36 border-r border-[#1c263c]">
                Time Slot
              </th>
              {DAYS.map((day) => (
                <th key={day} className="py-2.5 px-2 text-center font-semibold">
                  {compact ? day.slice(0, 3) : day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1c263c]">
            {TIME_SLOTS.map((slot) => (
              <tr key={slot.start} className="hover:bg-[#172136]/20 transition-colors">
                <td className="py-2 px-3 font-mono text-[10px] text-slate-300 border-r border-[#1c263c] bg-[#121827]/50 whitespace-nowrap">
                  {slot.label}
                </td>
                {DAYS.map((day) => {
                  const matched = getClassesForSlot(day, slot.start, slot.end);
                  const isClash = matched.length > 1;
                  return (
                    <td
                      key={day}
                      className={`p-1 align-top min-w-[95px] ${
                        compact ? "h-12" : "h-16"
                      } ${isClash ? "bg-rose-950/20" : ""}`}
                    >
                      {matched.map((cls) => (
                        <div
                          key={cls.id}
                          className={`p-1.5 rounded-lg border mb-1 ${
                            isClash
                              ? "bg-rose-950/80 text-rose-200 border-rose-700"
                              : colorMap[cls.courseCode] || COURSE_COLORS[0]
                          }`}
                        >
                          <div className="font-mono font-bold text-[10px] leading-tight">
                            {cls.courseCode}
                          </div>
                          <div className="text-[10px] opacity-90 truncate">
                            Sec {cls.sectionName}
                            {cls.room ? ` • ${cls.room}` : ""}
                          </div>
                        </div>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
