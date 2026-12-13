import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { CourseAttendance } from "./attendance-scoring";

function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const character of text.replace(/\s+/g, " ").trim()) {
    if (line && font.widthOfTextAtSize(line + character, size) > width) {
      lines.push(line.trim());
      line = "";
    }
    line += character;
  }
  if (line) lines.push(line.trim());
  return lines.length ? lines : [""];
}

/** Uses the already-scored course snapshot; never reinterprets attendance rules. */
export async function createAttendancePdf(course: CourseAttendance, fontBytes: ArrayBuffer): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, { subset: true });
  pdf.setTitle(`${course.className} — Attendance Report`);
  pdf.setSubject("Course attendance and earned student points");
  pdf.setCreator("Senior Project Attendance");

  const blue = rgb(0.16, 0.28, 0.60);
  const gray = rgb(0.35, 0.39, 0.46);
  const yellow = rgb(1, 0.96, 0.77);
  const border = rgb(0.85, 0.87, 0.92);
  const width = 612;
  const height = 792;
  const margin = 36;
  let page: PDFPage = pdf.addPage([width, height]);
  let y = 0;

  function text(value: string, x: number, top: number, size = 9, color = gray) {
    page.drawText(value, { x, y: top, size, font, color });
  }
  function right(value: string, x: number, top: number, color = gray) {
    text(value, x - font.widthOfTextAtSize(value, 9), top, 9, color);
  }
  function startPage(nextPage: PDFPage) {
    page = nextPage;
    text("Who attended how often", margin, 750, 18, blue);
    text(course.className, margin, 728, 11, blue);
    text(`${course.students.length} students · ${course.totalMeetings} completed meetings`, margin, 708);
    text("Attendance cutoff: 1:40 PM Eastern. Later check-ins excluded.", margin, 690);
    text("Open meetings are not yet scored.", margin, 675);
    page.drawRectangle({ x: margin, y: 637, width: width - margin * 2, height: 25, color: yellow });
    text("Student / ID", 44, 646, 9, blue);
    right("Meetings attended", 346, 646, blue);
    right("After cutoff", 423, 646, blue);
    right("Attendance", 509, 646, blue);
    right("Points", 568, 646, blue);
    y = 637;
  }

  startPage(page);
  for (const student of course.students) {
    const names = wrapText(student.name, font, 10, 180);
    const ids = wrapText(student.studentId, font, 8, 180);
    const rowHeight = Math.max(43, names.length * 13 + ids.length * 11 + 14);
    if (y - rowHeight < 50) startPage(pdf.addPage([width, height]));
    const top = y - 16;
    names.forEach((line, index) => text(line, 44, top - index * 13, 10, blue));
    ids.forEach((line, index) => text(line, 44, top - names.length * 13 - index * 11, 8));
    right(`${student.attended}/${course.totalMeetings}`, 346, top);
    right(String(student.excluded), 423, top);
    right(`${Math.round(student.rate * 100)}%`, 509, top, blue);
    right(String(student.score), 568, top, blue);
    y -= rowHeight;
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.5, color: border });
  }
  if (!course.students.length) text("No students recorded for this class yet.", 44, y - 25);
  const pages = pdf.getPages();
  pages.forEach((p, index) => {
    p.drawText(`Page ${index + 1} of ${pages.length}`, { x: margin, y: 28, size: 8, font, color: gray });
  });
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

export function attendancePdfFilename(className: string): string {
  return `${className.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-attendance-report.pdf`;
}

export async function deliverAttendancePdf(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}