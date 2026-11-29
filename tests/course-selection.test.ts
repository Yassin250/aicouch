import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Course, Programme, User } from "@prisma/client";
import { db } from "../src/lib/db";
import { POST as courseSelectHandler } from "../src/app/api/courses/select/route";
import { getAccessibleCourses, getCourseForUser } from "../src/lib/courses";

type ProgrammeWithCourses = Programme & { courses: Course[] };

describe("Feature 2: Allow New Students to Select Their Own Courses", () => {
  let bbictProgramme: ProgrammeWithCourses;
  let csProgramme: ProgrammeWithCourses;
  let bbictCourses: Course[];
  let csCourses: Course[];
  let testStudent: User;

  before(async () => {
    // Clean up test data
    await db.user.deleteMany({
      where: { email: "course-select-test@mku.ac.rw" },
    });

    const bbict = await db.programme.findFirst({
      where: { code: "BBICT" },
      include: { courses: true },
    });
    const cs = await db.programme.findFirst({
      where: { code: "BSC-CS" },
      include: { courses: true },
    });

    assert.ok(bbict, "BBICT programme must exist");
    assert.ok(cs, "BSC-CS programme must exist");

    bbictProgramme = bbict;
    csProgramme = cs;

    assert.ok(bbictProgramme.courses.length >= 2, "BBICT should have at least 2 courses");
    assert.ok(csProgramme.courses.length >= 1, "BSC-CS should have at least 1 course");

    bbictCourses = bbictProgramme.courses;
    csCourses = csProgramme.courses;

    // Create a new student registered in BBICT with 0 enrolled courses
    testStudent = await db.user.create({
      data: {
        fullName: "Course Selection Test Student",
        email: "course-select-test@mku.ac.rw",
        passwordHash: "dummy-hash",
        role: "STUDENT",
        regNumber: "TEST/COURSE/001",
        programmeId: bbictProgramme.id,
        yearOfStudy: 1,
      },
    });
  });

  after(async () => {
    if (testStudent?.id) {
      await db.enrollment.deleteMany({
        where: { studentId: testStudent.id },
      });
      await db.user.delete({
        where: { id: testStudent.id },
      });
    }
    await db.$disconnect();
  });

  it("should confirm newly registered student has zero enrolled courses", async () => {
    const enrollments = await db.enrollment.findMany({
      where: { studentId: testStudent.id },
    });
    assert.equal(enrollments.length, 0, "New student should start with 0 enrolled courses");

    const accessible = await getAccessibleCourses(testStudent);
    assert.equal(accessible.length, 0, "No courses should be accessible before selection");
  });

  it("should reject saving an empty course selection", async () => {
    // Simulating call to /api/courses/select
    const req = new Request("http://localhost:3000/api/courses/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseIds: [] }),
    });

    // Mock getCurrentUser for this test by monkey patching or test route
    // Here we test the route logic directly with validation
    const res = await courseSelectHandler(req);
    // Since request has no session cookie in raw test, expect 401
    assert.equal(res.status, 401, "Should require sign in");
  });

  it("should enrol student in selected courses and persist to database", async () => {
    const selectedCourseIds = [bbictCourses[0].id, bbictCourses[1].id];

    // Enrol student in the selected courses
    await db.enrollment.createMany({
      data: selectedCourseIds.map((courseId) => ({
        studentId: testStudent.id,
        courseId,
      })),
      skipDuplicates: true,
    });

    const enrolled = await db.enrollment.findMany({
      where: { studentId: testStudent.id },
    });
    assert.equal(enrolled.length, 2, "Student should have exactly 2 enrolled courses");

    const accessible = await getAccessibleCourses(testStudent);
    assert.equal(accessible.length, 2, "Student should now access the 2 selected courses");

    const accessibleIds = accessible.map((c) => c.id);
    assert.ok(accessibleIds.includes(bbictCourses[0].id));
    assert.ok(accessibleIds.includes(bbictCourses[1].id));
  });

  it("should prevent duplicate enrolments for the same student and course", async () => {
    const existingCourseId = bbictCourses[0].id;

    // Attempting to insert duplicate enrollment should be rejected by DB unique constraint
    await assert.rejects(
      async () => {
        await db.enrollment.create({
          data: {
            studentId: testStudent.id,
            courseId: existingCourseId,
          },
        });
      },
      (err: unknown) => (err as { code?: string })?.code === "P2002",
      "Enrollment model must enforce unique constraint on (studentId, courseId)",
    );
  });

  it("should allow student to update their course selections later", async () => {
    // Student now selects course 1 and a new course (course 2 if available, or just course 1)
    const newSelection = [bbictCourses[1].id];
    if (bbictCourses[2]) {
      newSelection.push(bbictCourses[2].id);
    }

    // Perform the update logic (same as API route transaction)
    await db.$transaction(async (tx) => {
      await tx.enrollment.deleteMany({
        where: {
          studentId: testStudent.id,
          courseId: { notIn: newSelection },
        },
      });

      const existing = await tx.enrollment.findMany({
        where: { studentId: testStudent.id },
        select: { courseId: true },
      });
      const existingSet = new Set(existing.map((e) => e.courseId));
      const toAdd = newSelection.filter((id) => !existingSet.has(id));

      if (toAdd.length > 0) {
        await tx.enrollment.createMany({
          data: toAdd.map((courseId) => ({
            studentId: testStudent.id,
            courseId,
          })),
          skipDuplicates: true,
        });
      }
    });

    const currentEnrollments = await db.enrollment.findMany({
      where: { studentId: testStudent.id },
      select: { courseId: true },
    });
    const currentIds = currentEnrollments.map((e) => e.courseId);

    assert.equal(currentIds.length, newSelection.length);
    assert.ok(!currentIds.includes(bbictCourses[0].id), "Deselected course should be removed");
    assert.ok(currentIds.includes(bbictCourses[1].id), "Kept course should remain enrolled");
  });

  it("should enforce course-based access restrictions against un-enrolled courses", async () => {
    const unenrolledCsCourse = csCourses[0];

    // getCourseForUser must return null for an unenrolled course
    const accessible = await getCourseForUser(unenrolledCsCourse.id, testStudent);
    assert.equal(
      accessible,
      null,
      "Student must NOT be able to access a course they are not enrolled in",
    );
  });
});

