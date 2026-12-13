import { describe, expect, it } from "vitest";
import { attendanceScore, calculateCourseAttendance, isEligibleCheckIn } from "./attendance-scoring";

const course = "CSCI 491 - Senior Project I";
const sessions = [
  { id: "a", class_name: "Senior Project 1", opened_at: "2026-10-20T17:00:00Z", closed_at: "2026-10-20T19:00:00Z" },
  { id: "b", class_name: course, opened_at: "2026-12-08T18:00:00Z", closed_at: "2026-12-08T20:00:00Z" },
  { id: "other", class_name: "CSCI 492 - Senior Project II", opened_at: "2026-12-08T18:00:00Z", closed_at: "2026-12-08T20:00:00Z" },
  { id: "open", class_name: course, opened_at: "2026-12-13T18:00:00Z", closed_at: null },
];

describe("course attendance scoring", () => {
  it("includes exactly 1:40 PM but excludes later check-ins in Eastern time, including daylight saving time", () => {
    expect(isEligibleCheckIn("2026-12-08T18:40:00.000Z")).toBe(true);
    expect(isEligibleCheckIn("2026-12-08T18:40:00.001Z")).toBe(false);
    expect(isEligibleCheckIn("2026-12-08T18:41:00Z")).toBe(false);
    expect(isEligibleCheckIn("2026-10-20T17:40:00Z")).toBe(true);
    expect(isEligibleCheckIn("2026-10-20T17:40:01Z")).toBe(false);
  });
  it("assigns rounded proportional scores between 1 and 20", () => {
    expect(attendanceScore(0)).toBe(1);
    expect(attendanceScore(0.5)).toBe(10);
    expect(attendanceScore(0.76)).toBe(15);
    expect(attendanceScore(1)).toBe(20);
  });
  it("shows every recorded course student, including excluded-only students, with individual totals", () => {
    const result = calculateCourseAttendance(course, sessions, [
      { session_id: "a", student_id: "1", name: "Alex", checked_in_at: "2026-10-20T17:30:00Z" },
      { session_id: "b", student_id: "1", name: "Alex", checked_in_at: "2026-12-08T18:30:00Z" },
      { session_id: "a", student_id: "2", name: "Blair", checked_in_at: "2026-10-20T17:30:00Z" },
      { session_id: "b", student_id: "2", name: "Blair", checked_in_at: "2026-12-08T18:50:00Z" },
      { session_id: "b", student_id: "3", name: "Casey", checked_in_at: "2026-12-08T18:50:00Z" },
      { session_id: "other", student_id: "4", name: "Other course", checked_in_at: "2026-12-08T18:30:00Z" },
      { session_id: "open", student_id: "1", name: "Alex", checked_in_at: "2026-12-13T18:30:00Z" },
    ]);
    expect(result.totalMeetings).toBe(2);
    expect(result.students).toEqual([
      { studentId: "1", name: "Alex", attended: 2, excluded: 0, rate: 1, score: 20 },
      { studentId: "2", name: "Blair", attended: 1, excluded: 1, rate: 0.5, score: 10 },
      { studentId: "3", name: "Casey", attended: 0, excluded: 1, rate: 0, score: 1 },
    ]);
  });
  it("counts distinct meetings, not duplicate check-in rows, and handles courses with no meetings", () => {
    const row = { session_id: "a", student_id: "1", name: "Alex", checked_in_at: "2026-10-20T17:30:00Z" };
    expect(calculateCourseAttendance(course, sessions, [row, row]).students[0]?.attended).toBe(1);
    expect(calculateCourseAttendance(course, [], [])).toEqual({ className: course, totalMeetings: 0, students: [] });
  });
});