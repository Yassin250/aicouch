import "./setup";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { POST as registerHandler } from "../src/app/api/auth/register/route";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { db } from "../src/lib/db";

describe("Feature 3: Prevent Duplicate Registration Numbers", () => {
  let testProgrammeId: string;
  const existingRegNumber = "TEST/2026/0099";
  const testStudentEmail = "test-unique-student@mku.ac.rw";
  const testStudentPassword = "TestPassword123!";

  before(async () => {
    // Clean up any leftovers from prior runs
    await db.user.deleteMany({
      where: {
        OR: [
          { email: testStudentEmail },
          { email: "test-duplicate-student@mku.ac.rw" },
          { regNumber: existingRegNumber },
          { regNumber: "test/2026/0099" },
        ],
      },
    });

    const programme = await db.programme.findFirst();
    assert.ok(programme, "A programme should exist in database");
    testProgrammeId = programme.id;

    // Create initial user with registration number
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Original Student",
        email: testStudentEmail,
        password: testStudentPassword,
        regNumber: existingRegNumber,
        programmeId: testProgrammeId,
        yearOfStudy: 1,
      }),
    });

    const res = await registerHandler(req);
    const body = await res.json();
    assert.equal(res.status, 200, `Initial registration failed: ${body.error}`);
    assert.equal(body.ok, true);
    assert.equal(body.hasEnrolledCourses, false);
  });

  after(async () => {
    // Clean up test users
    await db.user.deleteMany({
      where: {
        OR: [
          { email: testStudentEmail },
          { email: "test-duplicate-student@mku.ac.rw" },
          { email: "test-diff-case@mku.ac.rw" },
          { regNumber: existingRegNumber },
        ],
      },
    });
    await db.$disconnect();
  });

  it("should reject registration with identical registration number", async () => {
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Another Student",
        email: "test-duplicate-student@mku.ac.rw",
        password: "AnotherPassword123!",
        regNumber: existingRegNumber,
        programmeId: testProgrammeId,
        yearOfStudy: 1,
      }),
    });

    const res = await registerHandler(req);
    const body = await res.json();

    assert.equal(res.status, 409, "Should return 409 Conflict status");
    assert.equal(
      body.error,
      "This registration number is already in use. Please use your registered account or contact the administrator.",
    );
    assert.equal(body.code, "REG_NUMBER_EXISTS");
  });

  it("should reject registration with different letter casing (case-insensitive)", async () => {
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Case Sensitive Test",
        email: "test-diff-case@mku.ac.rw",
        password: "AnotherPassword123!",
        regNumber: existingRegNumber.toLowerCase(), // "test/2026/0099"
        programmeId: testProgrammeId,
        yearOfStudy: 1,
      }),
    });

    const res = await registerHandler(req);
    const body = await res.json();

    assert.equal(res.status, 409, "Should reject lowercased variant with 409");
    assert.equal(
      body.error,
      "This registration number is already in use. Please use your registered account or contact the administrator.",
    );
  });

  it("should enforce database-level unique constraint on regNumber", async () => {
    // Directly attempting db.user.create with the same regNumber should trigger Prisma P2002 error
    await assert.rejects(
      async () => {
        await db.user.create({
          data: {
            fullName: "Direct DB Duplicate",
            email: "direct-db@mku.ac.rw",
            passwordHash: "hash",
            role: "STUDENT",
            regNumber: existingRegNumber,
            programmeId: testProgrammeId,
            yearOfStudy: 1,
          },
        });
      },
      (err: unknown) => {
        return (err as { code?: string })?.code === "P2002";
      },
      "Database must enforce unique constraint (P2002) on regNumber",
    );
  });

  it("should ensure original student can still log in successfully", async () => {
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testStudentEmail,
        password: testStudentPassword,
      }),
    });

    const res = await loginHandler(req);
    const body = await res.json();

    assert.equal(res.status, 200, "Login must succeed for original user");
    assert.equal(body.ok, true);
    assert.equal(body.role, "STUDENT");
    assert.equal(body.hasEnrolledCourses, false, "New student should report 0 courses");
  });
});
