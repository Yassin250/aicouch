import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { createSession } from "@/lib/session";

const registerSchema = z.object({
  fullName: z.string().trim().min(3, "Enter your full name").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  regNumber: z.string().trim().min(3, "Enter your registration number").max(30),
  programmeId: z.string().min(1, "Select your programme"),
  yearOfStudy: z.coerce.number().int().min(1).max(5),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid details" },
      { status: 400 },
    );
  }

  const { fullName, email, password, regNumber, programmeId, yearOfStudy } =
    parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 },
    );
  }

  const regNumberClean = regNumber.trim();
  const existingReg = await db.user.findFirst({
    where: {
      regNumber: {
        equals: regNumberClean,
        mode: "insensitive",
      },
    },
  });
  if (existingReg) {
    return NextResponse.json(
      {
        error:
          "This registration number is already in use. Please use your registered account or contact the administrator.",
        code: "REG_NUMBER_EXISTS",
      },
      { status: 409 },
    );
  }

  const programme = await db.programme.findUnique({
    where: { id: programmeId },
  });
  if (!programme) {
    return NextResponse.json(
      { error: "That programme could not be found." },
      { status: 400 },
    );
  }

  let user;
  try {
    user = await db.user.create({
      data: {
        fullName,
        email,
        passwordHash: await hashPassword(password),
        role: "STUDENT",
        regNumber: regNumberClean,
        programmeId,
        yearOfStudy,
      },
    });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; meta?: { target?: string | string[] } };
    if (errorObj?.code === "P2002") {
      const target = Array.isArray(errorObj.meta?.target)
        ? errorObj.meta.target
        : [errorObj.meta?.target];
      const isReg = target.some(
        (t) =>
          typeof t === "string" &&
          (t.includes("regNumber") || t.includes("User_regNumber_key")),
      );
      if (isReg) {
        return NextResponse.json(
          {
            error:
              "This registration number is already in use. Please use your registered account or contact the administrator.",
            code: "REG_NUMBER_EXISTS",
          },
          { status: 409 },
        );
      }
      const isEmail = target.some(
        (t) =>
          typeof t === "string" &&
          (t.includes("email") || t.includes("User_email_key")),
      );
      if (isEmail) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 },
        );
      }
    }
    throw err;
  }

  // Newly registered students select their own courses; they start with 0 enrolled courses.
  await createSession({ userId: user.id, role: user.role });

  return NextResponse.json({
    ok: true,
    role: user.role,
    hasEnrolledCourses: false,
  });
}
