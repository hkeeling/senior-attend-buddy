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

function normalizedId(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "").toLowerCase().replace(/^0+(?=\d)/, "");
}

function nameParts(name: string): string[] {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/['’]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min((current[j - 1] ?? 0) + 1, (previous[j] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length] ?? a.length;
}

interface StudentIdentity {
  id: string;
  names: string[];
  count: number;
}

function likelySameStudent(a: StudentIdentity, b: StudentIdentity): boolean {
  const aId = normalizedId(a.id);
  const bId = normalizedId(b.id);
  if (aId && aId === bId) return true;
  return a.names.some((aName) => b.names.some((bName) => {
    const ap = nameParts(aName);
    const bp = nameParts(bName);
    if (ap.length < 2 || bp.length < 2) return false;
    const exactName = ap.join("") === bp.join("");
    const closeId = aId.length >= 6 && bId.length >= 6 && editDistance(aId, bId) <= 2;
    // An invalid entry (including a phone number) needs an exact full-name match.
    const invalidId = !/^\d{7,9}$/.test(a.id.replace(/[^a-zA-Z0-9]/g, "")) ||
      !/^\d{7,9}$/.test(b.id.replace(/[^a-zA-Z0-9]/g, ""));
    if (exactName) return closeId || invalidId;
    // Fuzzy names require a closer ID and agreement on both first and last name.
    return aId.length >= 6 && bId.length >= 6 && editDistance(aId, bId) <= 1 &&
      editDistance(ap[0] ?? "", bp[0] ?? "") <= 1 &&
      editDistance(ap[ap.length - 1] ?? "", bp[bp.length - 1] ?? "") <= 1;
  }));
}

function studentAliases(rows: ScoringCheckIn[]): Map<string, string> {
  const identities = new Map<string, StudentIdentity>();
  for (const row of rows) {
    const id = row.student_id.trim();
    const identity = identities.get(id) ?? { id, names: [], count: 0 };
    if (!identity.names.includes(row.name.trim())) identity.names.push(row.name.trim());
    identity.count++;
    identities.set(id, identity);
  }
  const validId = (id: string) => /^\d{7,9}$/.test(id.replace(/^@/, ""));
  const groups: StudentIdentity[][] = [];
  const aliases = new Map<string, string>();
  const ordered = [...identities.values()].sort((a, b) =>
    Number(validId(b.id)) - Number(validId(a.id)) || b.count - a.count || a.id.localeCompare(b.id));
  for (const identity of ordered) {
    // Require agreement with every member; never bridge distinct groups through a typo.
    const matches = groups.filter((group) => group.every((member) => likelySameStudent(identity, member)));
    const group = matches.length === 1 ? matches[0] : undefined;
    if (group) {
      aliases.set(identity.id, group[0]?.id ?? identity.id);
      group.push(identity);
    } else {
      groups.push([identity]);
      aliases.set(identity.id, identity.id);
    }
  }
  return aliases;
}

export function calculateCourseAttendance(
  className: string,
  sessions: ScoringSession[],
  checkIns: ScoringCheckIn[],
): CourseAttendance {
  const courseSessions = sessions.filter((s) => canonicalClassName(s.class_name) === className);
  const courseIds = new Set(courseSessions.map((s) => s.id));
  const heldIds = new Set(courseSessions.filter((s) => s.closed_at !== null).map((s) => s.id));
  const courseRows = checkIns.filter((row) => courseIds.has(row.session_id));
  const aliases = studentAliases(courseRows);
  const students = new Map<string, {
    name: string;
    latest: string;
    attended: Set<string>;
    excluded: Set<string>;
  }>();
  for (const row of courseRows) {
    const studentId = aliases.get(row.student_id.trim()) ?? row.student_id.trim();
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