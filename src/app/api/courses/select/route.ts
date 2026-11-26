import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";

const selectionSchema = z.object({
  courseIds: z
    .array(z.string().min(1))
    .min(1, "Please select at least one course to continue."),
});

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  if (user.role !== "STUDENT") {
    return NextResponse.json(
      { error: "Only students can enrol in courses." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = selectionSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid course selection." },
      { status: 400 },
    );
  }

  const { courseIds } = parsed.data;
  const uniqueCourseIds = Array.from(new Set(courseIds));

  // Verify that all requested courses exist and belong to the student's programme
  const programmeCourses = await db.course.findMany({
    where: {
      id: { in: uniqueCourseIds },
      ...(user.programmeId ? { programmeId: user.programmeId } : {}),
    },
    select: { id: true },
  });

  if (programmeCourses.length !== uniqueCourseIds.length) {
    return NextResponse.json(
      { error: "One or more selected courses are not available under your programme." },
      { status: 400 },
    );
  }

  // Update enrolments transactionally:
  // Remove any courses no longer selected, and add newly selected courses.
  await db.$transaction(async (tx) => {
    // Remove courses that were unselected
    await tx.enrollment.deleteMany({
      where: {
        studentId: user.id,
        courseId: { notIn: uniqueCourseIds },
      },
    });

    // Check existing to prevent duplicate insert attempts
    const existing = await tx.enrollment.findMany({
      where: { studentId: user.id },
      select: { courseId: true },
    });
    const existingSet = new Set(existing.map((e) => e.courseId));
    const newCourseIds = uniqueCourseIds.filter((id) => !existingSet.has(id));

    if (newCourseIds.length > 0) {
      await tx.enrollment.createMany({
        data: newCourseIds.map((courseId) => ({
          studentId: user.id,
          courseId,
        })),
        skipDuplicates: true,
      });
    }
  });

  return NextResponse.json({
    ok: true,
    enrolledCount: uniqueCourseIds.length,
  });
}

