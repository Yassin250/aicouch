import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";

import { requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { CourseSelectionForm } from "@/components/course-selection-form";

export const metadata = { title: "Select Courses" };

export default async function CourseSelectionPage() {
  const user = await requireStudent();

  const programme = user.programmeId
    ? await db.programme.findUnique({
        where: { id: user.programmeId },
        include: {
          courses: {
            orderBy: [
              { yearOfStudy: "asc" },
              { semester: "asc" },
              { code: "asc" },
            ],
          },
        },
      })
    : null;

  const currentEnrollments = await db.enrollment.findMany({
    where: { studentId: user.id },
    select: { courseId: true },
  });
  const initialSelectedIds = currentEnrollments.map((e) => e.courseId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="animate-rise">
        {initialSelectedIds.length > 0 ? (
          <Link
            href="/dashboard"
            className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft size={14} />
            Back to dashboard
          </Link>
        ) : null}

        <h1 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-ink">
          {initialSelectedIds.length > 0 ? "Manage Course Enrolment" : "Select Your Courses"}
        </h1>
        <p className="mt-1.5 text-[13.5px] text-muted">
          Choose the courses you are enrolled in. The AI Study Coach provides course-specific lecture
          materials, AI summaries, conversational tutoring and practice quizzes for your selected courses.
        </p>
      </div>

      {!programme || programme.courses.length === 0 ? (
        <div className="card animate-rise p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-soft text-amber">
            <AlertCircle size={24} />
          </div>
          <h2 className="mt-4 text-[16px] font-semibold text-ink">
            No courses available for your programme
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            There are currently no courses registered under{" "}
            <span className="font-medium text-ink">
              {programme ? `${programme.name} (${programme.code})` : "your programme"}
            </span>
            . Please contact your faculty administrator to set up course modules.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/profile" className="btn btn-ghost">
              View Profile
            </Link>
            <form action="/api/auth/logout" method="POST">
              <button type="submit" className="btn btn-primary">
                Sign out
              </button>
            </form>
          </div>
        </div>
      ) : (
        <CourseSelectionForm
          courses={programme.courses.map((c) => ({
            id: c.id,
            code: c.code,
            title: c.title,
            description: c.description,
            credits: c.credits,
            yearOfStudy: c.yearOfStudy,
            semester: c.semester,
          }))}
          initialSelectedIds={initialSelectedIds}
          programmeName={programme.name}
          programmeCode={programme.code}
        />
      )}
    </div>
  );
}

