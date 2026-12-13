export interface ScoringSession {
  id: string;
  class_name: string;
  opened_at: string;
  closed_at: string | null;
}

export interface ScoringCheckIn {
  session_id: string;
  student_id: string;
  name: string;
  checked_in_at: string;
}

export interface CourseStudent {
  studentId: string;
  name: string;
  attended: number;
  excluded: number;
  rate: number;
  score: number;
}

export interface CourseAttendance {
  className: string;
  totalMeetings: number;
  students: CourseStudent[];
}

export const ATTENDANCE_TIME_ZONE = "America/New_York";
const localTime = new Intl.DateTimeFormat("en-US", {
  timeZone: ATTENDANCE_TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function isEligibleCheckIn(iso: string): boolean {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return false;
  const parts = localTime.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  const second = Number(parts.find((p) => p.type === "second")?.value);
  // Exactly 1:40 PM is eligible; anything later is excluded.
  return hour * 3600 + minute * 60 + second <= 13 * 3600 + 40 * 60 &&
    !(hour === 13 && minute === 40 && second === 0 && date.getUTCMilliseconds() > 0);
}

export function attendanceScore(rate: number): number {
  return Math.max(1, Math.min(20, Math.round(rate * 20)));
}

export function canonicalClassName(name: string): string {
  return name === "Senior Project 1" ? "CSCI 491 - Senior Project I" : name;
}

export function calculateCourseAttendance(
  className: string,
  sessions: ScoringSession[],
  checkIns: ScoringCheckIn[],
): CourseAttendance {
  const courseSessions = sessions.filter((s) => canonicalClassName(s.class_name) === className);
  const courseIds = new Set(courseSessions.map((s) => s.id));
  const heldIds = new Set(courseSessions.filter((s) => s.closed_at !== null).map((s) => s.id));
  const students = new Map<string, {
    name: string;
    latest: string;
    attended: Set<string>;
    excluded: Set<string>;
  }>();
  for (const row of checkIns) {
    if (!courseIds.has(row.session_id)) continue;
    const studentId = row.student_id.trim();
    const student = students.get(studentId) ?? {
      name: row.name.trim(), latest: row.checked_in_at,
      attended: new Set<string>(), excluded: new Set<string>(),
    };
    if (row.checked_in_at >= student.latest) {
      student.name = row.name.trim();
      student.latest = row.checked_in_at;
    }
    if (heldIds.has(row.session_id)) {
      if (isEligibleCheckIn(row.checked_in_at)) student.attended.add(row.session_id);
      else student.excluded.add(row.session_id);
    }
    students.set(studentId, student);
  }
  return {
    className,
    totalMeetings: heldIds.size,
    students: [...students.entries()].map(([studentId, student]) => {
      const attended = student.attended.size;
      const rate = heldIds.size ? attended / heldIds.size : 0;
      return {
        studentId, name: student.name, attended, rate,
        excluded: [...student.excluded].filter((id) => !student.attended.has(id)).length,
        score: attendanceScore(rate),
      };
    }).sort((a, b) => a.name.localeCompare(b.name) || a.studentId.localeCompare(b.studentId)),
  };
}