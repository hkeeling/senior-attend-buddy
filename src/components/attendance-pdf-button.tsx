import { useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "./ui/button";
import type { CourseAttendance } from "@/lib/attendance-scoring";

export function AttendancePdfButton({ course }: { course: CourseAttendance | undefined }) {
  const [report, setReport] = useState<{ course: CourseAttendance; blob: Blob; download: () => Promise<void> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    if (!course) return;
    async function prepare(selected: CourseAttendance) {
      try {
        const tools = await import("@/lib/attendance-pdf");
        const response = await fetch("/fonts/attendance-report.ttf");
        if (!response.ok) throw new Error("Unable to load PDF font");
        const blob = await tools.createAttendancePdf(selected, await response.arrayBuffer());
        if (!cancelled) {
          const filename = tools.attendancePdfFilename(selected.className);
          setReport({ course: selected, blob, download: () => tools.deliverAttendancePdf(blob, filename) });
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    void prepare(course);
    return () => { cancelled = true; };
  }, [course, attempt]);

  const ready = report?.course === course && !!course;
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        disabled={!ready && !failed}
        aria-busy={!ready && !failed}
        onClick={() => {
          if (failed) { setAttempt((value) => value + 1); return; }
          if (ready && report) void report.download().catch(() => setFailed(true));
        }}
      >
        <FileDown className="size-4" aria-hidden="true" />
        PDF Report
      </Button>
      {failed && <p role="alert" className="mt-2 text-xs text-destructive">Unable to prepare the PDF. Click PDF Report to retry.</p>}
    </div>
  );
}