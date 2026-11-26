"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Loader2,
} from "lucide-react";

export type SelectableCourse = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  credits: number;
  yearOfStudy: number;
  semester: number;
};

type Props = {
  courses: SelectableCourse[];
  initialSelectedIds: string[];
  programmeName: string;
  programmeCode: string;
};

export function CourseSelectionForm({
  courses,
  initialSelectedIds,
  programmeName,
  programmeCode,
}: Props) {
  const router = useRouter();
  const alertId = useId();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialSelectedIds),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasExistingEnrollments = initialSelectedIds.length > 0;

  function toggleCourse(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectAll() {
    setSelectedIds(new Set(courses.map((c) => c.id)));
  }

  function clearAll() {
    setSelectedIds(new Set());
  }

  // Group courses by Year of Study and Semester
  const groupedCourses = courses.reduce<
    Record<string, { year: number; semester: number; items: SelectableCourse[] }>
  >((acc, course) => {
    const key = `Year ${course.yearOfStudy} · Semester ${course.semester}`;
    if (!acc[key]) {
      acc[key] = {
        year: course.yearOfStudy,
        semester: course.semester,
        items: [],
      };
    }
    acc[key].items.push(course);
    return acc;
  }, {});

  function toggleGroup(items: SelectableCourse[]) {
    const groupIds = items.map((i) => i.id);
    const allSelected = groupIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        groupIds.forEach((id) => next.delete(id));
      } else {
        groupIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (selectedIds.size === 0) {
      setError("Please select at least one course to continue.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/courses/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseIds: Array.from(selectedIds) }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error ?? "Failed to save course selections.");
        setBusy(false);
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your connection.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top summary card */}
      <div className="card animate-rise flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <GraduationCap size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">{programmeName}</span>
              <span className="chip border-line bg-surface-muted text-muted font-mono text-[11px]">
                {programmeCode}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {hasExistingEnrollments
                ? `You are currently enrolled in ${initialSelectedIds.length} course(s). Adjust your selections below.`
                : "Select the courses you are currently attending to access lecture materials and AI tutoring."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="btn btn-ghost text-[12.5px]"
          >
            Select all ({courses.length})
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="btn btn-ghost text-[12.5px]"
          >
            Clear selection
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          aria-live="polite"
          id={alertId}
          className="flex items-start gap-2.5 rounded-lg border border-rose-soft bg-rose-soft px-4 py-3 text-[13px] text-rose"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      ) : null}

      {/* Courses by Year and Semester */}
      <div className="space-y-6">
        {Object.entries(groupedCourses).map(([groupTitle, group]) => {
          const groupIds = group.items.map((i) => i.id);
          const allGroupSelected = groupIds.every((id) => selectedIds.has(id));

          return (
            <div key={groupTitle} className="space-y-3">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <BookOpen size={15} className="text-brand" />
                  <h2 className="text-[14px] font-semibold text-ink">
                    {groupTitle}
                  </h2>
                  <span className="text-[12px] text-muted">
                    ({group.items.length} {group.items.length === 1 ? "course" : "courses"})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.items)}
                  className="text-[12px] font-medium text-brand hover:text-brand-dark"
                >
                  {allGroupSelected ? "Deselect group" : "Select group"}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {group.items.map((course) => {
                  const isChecked = selectedIds.has(course.id);
                  return (
                    <div
                      key={course.id}
                      onClick={() => toggleCourse(course.id)}
                      onKeyDown={(event) => {
                        if (event.key === " " || event.key === "Enter") {
                          event.preventDefault();
                          toggleCourse(course.id);
                        }
                      }}
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      className={`card group cursor-pointer p-4 transition-all hover:border-brand-ring ${
                        isChecked
                          ? "border-brand-ring bg-brand-soft/20 shadow-[0_2px_12px_rgba(35,83,71,0.08)]"
                          : "hover:bg-surface-muted/40"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            isChecked
                              ? "border-brand bg-brand text-white"
                              : "border-line bg-surface text-transparent group-hover:border-ink-soft"
                          }`}
                        >
                          <Check size={13} strokeWidth={2.5} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="chip border-line bg-surface-muted font-mono text-[10.5px] font-semibold text-ink">
                              {course.code}
                            </span>
                            <span className="text-[11px] font-medium text-muted">
                              {course.credits} Credits
                            </span>
                          </div>

                          <h3 className="mt-2 text-[14px] font-medium leading-snug text-ink">
                            {course.title}
                          </h3>

                          {course.description ? (
                            <p className="mt-1 line-clamp-2 text-[12px] text-muted">
                              {course.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating or fixed bottom bar */}
      <div className="sticky bottom-4 z-10 card flex flex-wrap items-center justify-between gap-4 border-brand-ring p-4 shadow-lg backdrop-blur bg-surface/95">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-ink">
            {selectedIds.size} of {courses.length} courses selected
          </span>
          {selectedIds.size === 0 ? (
            <span className="text-[12px] text-rose font-medium">
              (Choose at least 1 course)
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          {hasExistingEnrollments ? (
            <Link href="/dashboard" className="btn btn-ghost">
              Cancel
            </Link>
          ) : null}

          <button
            type="submit"
            disabled={busy || selectedIds.size === 0}
            className="btn btn-primary px-5 py-2.5"
          >
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Saving enrolments…
              </>
            ) : (
              <>
                Confirm enrolment ({selectedIds.size})
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}

