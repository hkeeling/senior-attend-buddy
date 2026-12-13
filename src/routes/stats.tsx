import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SignOutButton } from "@/components/sign-out-button";
import { AttendancePdfButton } from "@/components/attendance-pdf-button";
import { CLASS_OPTIONS, getAttendanceStats } from "@/lib/attendance.functions";
import { requireSignedIn } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const statsQuery = queryOptions({
  queryKey: ["attendance-stats"],
  queryFn: () => getAttendanceStats(),
  refetchInterval: 15000,
});

export const Route = createFileRoute("/stats")({
  ssr: false,
  beforeLoad: ({ location }) => requireSignedIn(location),
  head: () => ({
    meta: [
      { title: "Attendance Stats & Scores — Senior Project Attendance" },
      {
        name: "description",
        content:
          "View course-specific attendance percentages, 20-point scores, and attendance trends by date or week.",
      },
      { property: "og:title", content: "Attendance Stats & Scores — Senior Project Attendance" },
      {
        property: "og:description",
        content: "Course-specific student attendance percentages, 20-point scores, and weekly trends.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StatsPage,
});

function formatDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function StatsPage() {
  const { data } = useSuspenseQuery(statsQuery);
  const [mode, setMode] = useState<"date" | "week">("date");
  const [className, setClassName] = useState<string>(CLASS_OPTIONS[0].name);
  const course = data.courses.find((c) => c.className === className);

  const points = (mode === "date" ? data.byDate : data.byWeek).map((p) => ({
    ...p,
    label: mode === "date" ? formatDay(p.key) : `Wk of ${formatDay(p.key)}`,
  }));

  return (
    <div className="flex-1 bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Attendance
            </p>
            <h1 className="font-display text-xl font-semibold text-primary">
              Stats &amp; trends
            </h1>
          </div>
          <div className="flex gap-2">
            <a
              href="/instructor"
              className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
            >
              Back to sessions
            </a>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="Sessions held" value={String(data.totalSessions)} />
          <StatCard label="Students seen" value={String(data.totalStudents)} />
          <StatCard
            label="Avg. present"
            value={data.averagePresent.toFixed(1)}
          />
          <StatCard label="Avg. attendance" value={pct(data.averageRate)} />
        </div>

        <section className="mt-8 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-primary">
              Attendance trend
            </h2>
            <div className="flex rounded-xl border border-border p-1">
              {(["date", "week"] as const).map((m) => (
                <Button
                  key={m}
                  size="sm"
                  variant={mode === m ? "default" : "ghost"}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === m
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent"
                  }`}
                >
                  {m === "date" ? "By date" : "By week"}
                </Button>
              ))}
            </div>
          </div>

          {points.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No sessions yet — open a session and check-ins will show up here.
            </p>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={points}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--card)",
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [String(v), "Check-ins"]}
                  />
                  <Bar
                    dataKey="present"
                    fill="var(--primary)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="mt-8 border-t border-border pt-6" aria-labelledby="student-attendance-heading">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="student-attendance-heading" className="font-display text-lg font-semibold text-primary">
                Who attended how often
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {course?.students.length ?? 0} students · {course?.totalMeetings ?? 0} completed meetings
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
              <div className="w-full sm:w-80">
              <label id="stats-class-label" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Class</label>
              <Select value={className} onValueChange={setClassName}>
                <SelectTrigger aria-labelledby="stats-class-label" className="bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CLASS_OPTIONS.map((c) => <SelectItem key={c.code} value={c.name}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              </div>
              <AttendancePdfButton course={course} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-l-4 border-primary bg-secondary px-4 py-3 text-xs text-secondary-foreground">
            <span>Attendance cutoff: 1:40 PM Eastern</span>
            <span>Score: percentage × 20, rounded · minimum 1 point</span>
            <span>Open meetings not yet scored</span>
          </div>
          {!course?.students.length ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No students recorded for this class yet.</p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[570px] text-sm" aria-label="Student attendance scores">
                <thead className="border-b border-border bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-3 font-semibold">Student</th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">Meetings attended</th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">After cutoff</th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">Attendance</th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {course.students.map((student) => (
                    <tr key={student.studentId} className="hover:bg-accent/30">
                      <th scope="row" className="max-w-72 px-3 py-3 text-left font-normal">
                        <p className="break-words font-medium text-foreground">{student.name}</p>
                        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{student.studentId}</p>
                      </th>
                      <td className="px-3 py-3 text-right font-mono text-muted-foreground">{student.attended}/{course.totalMeetings}</td>
                      <td className="px-3 py-3 text-right font-mono text-muted-foreground">{student.excluded}</td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-primary">{pct(student.rate)}</td>
                      <td className="px-3 py-3 text-right"><span className="inline-block min-w-16 rounded-md bg-accent px-2 py-1 font-mono font-semibold text-primary">{student.score}/20</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-semibold text-primary">
        {value}
      </p>
    </div>
  );
}
