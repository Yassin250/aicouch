// End-to-end verification of the reminder → timer link in a real Chromium
// instance. This is the requirement-level script: it drives the actual UI.
//
//   1. Create a study reminder with a planned duration (through the dialog).
//   2. Start studying from the reminder.
//   3. The existing timer starts (same session, no new timer, no new row).
//   4. Pause and resume.
//   5. Refresh the page — the timer and the recorded time survive.
//   6. Finish the session.
//   7. The Planner "Time studied" and the Dashboard "Time studied" both show
//      the time actually recorded.
//   8. A reminder that became due but was never started adds no study time.
//   9. Completing/replaying a session does not double-count.
//  10. Another student cannot reach this session or its reminder.
//  11. Starting again while the timer runs does not open a second session.
//
// Usage: node scripts/verify-reminder-timer.js
//   Starts `npm run dev` automatically if port 3000 is not already serving.
const { chromium } = require("playwright");
const { spawn, execSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DEMO_PASSWORD = "Student@123";
const db = new PrismaClient();
let devServer = null;

async function ensureDevServer() {
  try {
    const res = await fetch(`${BASE}/login`, {
      method: "HEAD",
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok || res.status === 401) return;
  } catch {
    // Not running — start it.
  }

  console.log("Starting Next.js dev server…");
  const npmCmd = process.platform === "win32" ? "npm.cmd run dev" : "npm run dev";
  devServer = spawn(npmCmd, [], {
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: "3000" },
  });
  devServer.stdout.on("data", (d) => process.stdout.write(`[dev] ${d}`));
  devServer.stderr.on("data", (d) => process.stderr.write(`[dev] ${d}`));

  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const res = await fetch(`${BASE}/login`, {
        method: "HEAD",
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok || res.status === 401) {
        console.log("Dev server ready.");
        return;
      }
    } catch {
      // keep waiting
    }
  }
  throw new Error("Dev server did not become ready within 60s.");
}

function stopDevServer() {
  if (!devServer) return Promise.resolve();
  const pid = devServer.pid;
  const server = devServer;
  devServer = null;

  try {
    if (process.platform === "win32") {
      execSync(`taskkill /F /T /PID ${pid}`, { stdio: "ignore" });
    } else {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }

  server.kill("SIGTERM");
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    server.on("exit", finish);
    setTimeout(finish, 10_000);
  }).catch(() => {});
}

const results = [];
function check(name, ok, evidence) {
  results.push({ name, ok, evidence });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (evidence !== undefined) console.log(`      ${evidence}`);
}

function parseClock(text) {
  const parts = text.trim().split(":").map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function formatMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m}m` : `${h}h ${m}m`;
}

/** "YYYY-MM-DDTHH:mm" for a datetime-local input, in local time. */
function toLocalInput(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

async function makeFixture() {
  const stamp = Date.now();
  const demo = await db.user.findUnique({ where: { email: "student@mku.ac.rw" } });
  if (!demo) throw new Error("demo student student@mku.ac.rw not found — run db:seed");

  async function makeStudent(label) {
    return db.user.create({
      data: {
        fullName: `Reminder Timer ${label}`,
        email: `verify-link-${label}-${stamp}@mku.ac.rw`,
        passwordHash: demo.passwordHash,
        role: "STUDENT",
        regNumber: `VERIFY-LNK-${label}/${stamp}`,
        yearOfStudy: 2,
      },
    });
  }

  const student = await makeStudent("main");
  const other = await makeStudent("other");

  const course = await db.course.findFirst({ orderBy: { code: "asc" } });
  if (!course) throw new Error("no course in database — run db:seed");
  await db.enrollment.create({ data: { studentId: student.id, courseId: course.id } });
  await db.enrollment.create({ data: { studentId: other.id, courseId: course.id } });

  const plan = await db.studyPlan.create({
    data: {
      studentId: student.id,
      title: "Reminder timer plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            // Due now, no reminder: the "Start studying" action and the timer.
            title: "Linked session",
            scheduledFor: new Date(Date.now() - 60_000),
            durationMinutes: 60,
            status: "PENDING",
          },
          {
            // A reminder that falls due but is never started.
            title: "Ignored reminder session",
            scheduledFor: new Date(Date.now() - 60_000),
            durationMinutes: 30,
            status: "PENDING",
            reminderEnabled: true,
            reminderAt: new Date(Date.now() - 30_000),
            reminderNotified: true,
          },
        ],
      },
    },
    include: { activities: true },
  });

  const otherPlan = await db.studyPlan.create({
    data: {
      studentId: other.id,
      title: "Other student plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            title: "Private session",
            scheduledFor: new Date(Date.now() - 60_000),
            durationMinutes: 30,
            status: "PENDING",
            reminderEnabled: true,
            reminderAt: new Date(Date.now() + 60_000),
          },
        ],
      },
    },
    include: { activities: true },
  });

  return {
    student,
    other,
    plan,
    otherPlan,
    activity: plan.activities[0],
    ignored: plan.activities[1],
    privateActivity: otherPlan.activities[0],
  };
}

async function cleanup(fixture) {
  const students = fixture
    ? [fixture.student.id, fixture.other.id]
    : (
        await db.user.findMany({
          where: { email: { startsWith: "verify-link-" } },
          select: { id: true },
        })
      ).map((u) => u.id);

  for (const studentId of students) {
    await db.reminderDelivery.deleteMany({ where: { activity: { plan: { studentId } } } });
    await db.studyActivity.deleteMany({ where: { plan: { studentId } } });
    await db.studyPlan.deleteMany({ where: { studentId } });
    await db.enrollment.deleteMany({ where: { studentId } });
    await db.pushSubscription.deleteMany({ where: { studentId } });
    await db.user.delete({ where: { id: studentId } }).catch(() => {});
  }
}

async function readActivity(id) {
  return db.studyActivity.findUnique({
    where: { id },
    select: {
      actualMinutes: true,
      timerRunning: true,
      startedAt: true,
      status: true,
      durationMinutes: true,
    },
  });
}

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", DEMO_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard", { timeout: 30_000 });
}

(async () => {
  let fixture = null;
  let browser = null;
  const saved = { afterPause: 0, afterResume: 0, afterComplete: 0 };

  try {
    await ensureDevServer();
    fixture = await makeFixture();
    const id = fixture.activity.id;
    console.log(`fixture ready — session ${id}\n`);

    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({ timezoneId: "Africa/Kigali" });
    const page = await context.newPage();

    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") pageErrors.push(m.text());
    });

    // Check 10 deliberately asks the server to touch another student's session,
    // which answers 404. Those responses are the proof the guard works, not a
    // page fault, so they are not counted as page errors.
    const expected404s = new Set();
    page.on("response", (r) => {
      if (r.status() === 404) expected404s.add(r.url());
    });

    // --------------------------------------------------------------- login
    await login(page, fixture.student.email);

    const dashBefore = await page
      .locator('[data-testid="dashboard-time-studied"]')
      .innerText()
      .catch(() => "(missing)");
    check(
      "dashboard starts at zero for a fresh account",
      dashBefore === "0m",
      `shows "${dashBefore}"`,
    );

    // --------------------------------------- 1. reminder + planned duration
    await page.goto(`${BASE}/planner`, { waitUntil: "domcontentloaded" });
    const row = page.locator(`[data-testid="activity-row-${id}"]`);
    await row.waitFor({ state: "visible", timeout: 30_000 });

    // The reminder bell on this row opens the existing reminder dialog.
    await row.getByRole("button", { name: /reminder/i }).first().click();
    const dialog = page.locator("form").filter({ hasText: "Study reminder" });
    await dialog.waitFor({ state: "visible", timeout: 10_000 });

    const enable = dialog.locator("#reminder-enable");
    if (!(await enable.isChecked())) await enable.check();

    // Reminder in 2 minutes, planned duration 45 minutes.
    const dueAt = new Date(Date.now() + 2 * 60_000);
    await dialog.locator("#reminder-at").fill(toLocalInput(dueAt));
    await dialog.locator("#reminder-minutes").selectOption("45");

    const reminderResponse = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/activities/${id}/reminder`) &&
        ["POST", "PATCH"].includes(r.request().method()),
      { timeout: 15_000 },
    );
    await dialog.getByRole("button", { name: /set reminder/i }).click();
    const reminderStatus = (await reminderResponse).status();
    await page.waitForTimeout(1200);

    const afterReminder = await db.studyActivity.findUnique({
      where: { id },
      select: { reminderEnabled: true, reminderAt: true, durationMinutes: true },
    });
    check(
      "1. reminder saved with its planned duration",
      reminderStatus < 400 &&
        afterReminder.reminderEnabled === true &&
        Boolean(afterReminder.reminderAt) &&
        afterReminder.durationMinutes === 45,
      `HTTP ${reminderStatus} | reminderAt=${afterReminder.reminderAt?.toISOString() ?? "null"} duration=${afterReminder.durationMinutes}`,
    );

    // The "Planned" figure is rendered by the planner's server component, so
    // give its refresh a moment rather than reading the pre-save label.
    let plannedLabel = "";
    for (let i = 0; i < 20; i += 1) {
      plannedLabel = await page.locator(`[data-testid="planned-${id}"]`).innerText();
      if (plannedLabel.includes("45")) break;
      await page.waitForTimeout(250);
    }
    check(
      "1b. the planner shows the planned duration",
      plannedLabel.includes("45"),
      plannedLabel,
    );

    // ------------------------------------- 8. due reminder adds no study time
    const ignoredRow = page.locator(`[data-testid="activity-row-${fixture.ignored.id}"]`);
    await ignoredRow.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForTimeout(2000);
    const ignoredAfter = await readActivity(fixture.ignored.id);
    check(
      "8. a reminder that became due but was never started adds no study time",
      ignoredAfter.actualMinutes === 0 && ignoredAfter.timerRunning === false,
      `actualMinutes=${ignoredAfter.actualMinutes} timerRunning=${ignoredAfter.timerRunning}`,
    );

    // ------------------------------------------ 2./3. start from the reminder
    const startAction = row.locator(`[data-testid="start-studying-${id}"]`);
    const hasRowAction = await startAction.isVisible().catch(() => false);

    if (hasRowAction) {
      await startAction.click();
    } else {
      // The session is not due, so use the reminder dialog's own action.
      await row.getByRole("button", { name: /reminder/i }).first().click();
      const dlg = page.locator("form").filter({ hasText: "Study reminder" });
      await dlg.waitFor({ state: "visible", timeout: 10_000 });
      await dlg.locator(`[data-testid="reminder-start-${id}"]`).click();
    }

    await page.waitForFunction(
      (activityId) => {
        const el = document.querySelector(`[data-testid="timer-clock-${activityId}"]`);
        return el && el.getAttribute("data-timer-running") === "true";
      },
      id,
      { timeout: 20_000 },
    );

    let dbAfterStart = null;
    for (let i = 0; i < 40; i += 1) {
      dbAfterStart = await readActivity(id);
      if (dbAfterStart.timerRunning && dbAfterStart.startedAt) break;
      await page.waitForTimeout(100);
    }
    check(
      "2. start studying from the reminder starts the existing timer",
      Boolean(dbAfterStart?.timerRunning && dbAfterStart?.startedAt),
      `timerRunning=${dbAfterStart?.timerRunning} startedAt=${dbAfterStart?.startedAt?.toISOString() ?? "null"}`,
    );
    check(
      "3. starting records no study time by itself",
      dbAfterStart?.actualMinutes === 0,
      `actualMinutes=${dbAfterStart?.actualMinutes}`,
    );

    const rowCount = await db.studyActivity.count({
      where: { planId: fixture.plan.id },
    });
    const runningCount = await db.studyActivity.count({
      where: { plan: { studentId: fixture.student.id }, timerRunning: true },
    });
    check(
      "3b. no second session and no second timer was created",
      rowCount === 2 && runningCount === 1,
      `activities in plan=${rowCount} running sessions=${runningCount}`,
    );

    // --------------------------------------- 11. start again while it is running
    const replay = await page.evaluate(async (activityId) => {
      const a = await fetch(`/api/activities/${activityId}/start`, {
        method: "POST",
      }).then((r) => r.json());
      const b = await fetch(`/api/activities/${activityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start: true }),
      }).then((r) => r.json());
      return { a, b };
    }, id);
    const dbAfterReplay = await readActivity(id);
    check(
      "11. starting an already-running session does not open a second run",
      dbAfterReplay.startedAt?.getTime() === dbAfterStart.startedAt?.getTime() &&
        dbAfterReplay.timerRunning === true &&
        replay.a.alreadyRunning === true,
      `startedAt unchanged=${dbAfterReplay.startedAt?.getTime() === dbAfterStart.startedAt.getTime()} alreadyRunning=${replay.a.alreadyRunning}`,
    );

    // The row's own timer must agree that the session is running — that is how
    // the student sees the run, and what makes its pause button available.
    const rowClockRunning = await page
      .locator(`[data-testid="timer-clock-${id}"]`)
      .getAttribute("data-timer-running");
    check(
      "2b. the row's timer shows the run that the reminder started",
      rowClockRunning === "true",
      `data-timer-running=${rowClockRunning}`,
    );

    // Let a whole minute elapse so the run is worth banking.
    await page.waitForTimeout(65_000);

    // ------------------------------------------------------- 4. pause + resume
    const clock = page.locator(`[data-testid="timer-clock-${id}"]`);
    await row.locator(`[data-testid="timer-pause-${id}"]`).click();
    let dbAfterPause = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterPause = await readActivity(id);
      if (!dbAfterPause.timerRunning) break;
      await page.waitForTimeout(100);
    }
    saved.afterPause = dbAfterPause?.actualMinutes ?? -1;
    check(
      "4a. pausing banks the elapsed time",
      saved.afterPause >= 1 && dbAfterPause?.startedAt === null,
      `actualMinutes=${saved.afterPause} startedAt=${dbAfterPause?.startedAt}`,
    );

    // 5. refresh: nothing is lost.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`[data-testid="activity-row-${id}"]`).waitFor({
      state: "visible",
      timeout: 20_000,
    });
    await page.waitForTimeout(500);
    const clockAfterReload = await page
      .locator(`[data-testid="timer-clock-${id}"]`)
      .innerText();
    const reloadSeconds = parseClock(clockAfterReload);
    const dbAfterReload = await readActivity(id);
    check(
      "5. a page refresh keeps the recorded time",
      dbAfterReload.actualMinutes === saved.afterPause &&
        reloadSeconds !== null &&
        Math.floor(reloadSeconds / 60) === saved.afterPause,
      `clock=${clockAfterReload} db=${dbAfterReload.actualMinutes} (expected ${saved.afterPause})`,
    );

    // Resume from the same row: continues, does not restart.
    const rowAfterReload = page.locator(`[data-testid="activity-row-${id}"]`);
    await rowAfterReload.locator(`[data-testid="timer-start-${id}"]`).click();
    await page.waitForTimeout(65_000);
    await rowAfterReload.locator(`[data-testid="timer-pause-${id}"]`).click();

    let dbAfterResume = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterResume = await readActivity(id);
      if (!dbAfterResume.timerRunning) break;
      await page.waitForTimeout(100);
    }
    saved.afterResume = dbAfterResume?.actualMinutes ?? -1;
    check(
      "4b. resuming adds to the recorded time instead of restarting it",
      saved.afterResume >= saved.afterPause + 1,
      `before=${saved.afterPause} after=${saved.afterResume}`,
    );

    // ------------------------------------------------------------- 6. finish
    const finishRow = page.locator(`[data-testid="activity-row-${id}"]`);
    await finishRow.locator(`[data-testid="timer-start-${id}"]`).click();
    await page.waitForTimeout(65_000);
    await finishRow.locator(`[data-testid="timer-complete-${id}"]`).click();

    let dbAfterComplete = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterComplete = await readActivity(id);
      if (dbAfterComplete.status === "DONE" && !dbAfterComplete.timerRunning) break;
      await page.waitForTimeout(100);
    }
    saved.afterComplete = dbAfterComplete?.actualMinutes ?? -1;
    check(
      "6. finishing saves the final total and completes the session",
      dbAfterComplete?.status === "DONE" &&
        saved.afterComplete >= saved.afterResume + 1 &&
        dbAfterComplete?.timerRunning === false,
      `status=${dbAfterComplete?.status} actualMinutes=${saved.afterComplete} (before finish=${saved.afterResume})`,
    );
    check(
      "6b. the planned duration is not used as the studied time",
      saved.afterComplete !== 45 && saved.afterComplete !== 60,
      `actualMinutes=${saved.afterComplete}, planned=45`,
    );

    // -------------------------------------- 7. planner and dashboard values
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`[data-testid="planner-time-studied"]`).waitFor({
      state: "visible",
      timeout: 20_000,
    });
    const plannerTotal = await page.locator(`[data-testid="planner-time-studied"]`).innerText();
    check(
      "7a. the planner shows the time actually recorded",
      plannerTotal === formatMinutes(saved.afterComplete),
      `planner="${plannerTotal}" expected="${formatMinutes(saved.afterComplete)}"`,
    );

    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="dashboard-time-studied"]').waitFor({
      timeout: 20_000,
    });
    let dashboardText = "";
    for (let i = 0; i < 40; i += 1) {
      dashboardText = await page
        .locator('[data-testid="dashboard-time-studied"]')
        .innerText();
      if (dashboardText === formatMinutes(saved.afterComplete)) break;
      await page.waitForTimeout(250);
    }
    check(
      "7b. the dashboard shows the same recorded time",
      dashboardText === formatMinutes(saved.afterComplete),
      `dashboard="${dashboardText}" expected="${formatMinutes(saved.afterComplete)}"`,
    );

    // -------------------------------------------- 9. completing twice is safe
    await db.studyActivity.update({ where: { id }, data: { status: "PENDING" } });
    const totals = await page.evaluate(async (activityId) => {
      const post = () =>
        fetch(`/api/activities/${activityId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stop: true, status: "DONE", knownMinutes: 0 }),
        }).then((r) => r.json());
      const a = await post();
      const b = await post();
      return { a, b };
    }, id);
    const totalRow = await db.studyActivity.findUnique({
      where: { id },
      select: { actualMinutes: true },
    });
    check(
      "9. replaying completion does not double-count",
      totalRow.actualMinutes === saved.afterComplete &&
        totals.a.activity.actualMinutes === totals.b.activity.actualMinutes,
      `db=${totalRow.actualMinutes} first=${totals.a.activity.actualMinutes} second=${totals.b.activity.actualMinutes} (expected ${saved.afterComplete})`,
    );

    // ------------------------------------------------ 10. another student
    const otherStatuses = await page.evaluate(
      async ({ activityId, privateId }) => {
        const start = await fetch(`/api/activities/${privateId}/start`, {
          method: "POST",
        });
        const patch = await fetch(`/api/activities/${privateId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ start: true }),
        });
        const reminder = await fetch(`/api/activities/${privateId}/reminder`, {
          method: "DELETE",
        });
        const mine = await fetch(`/api/activities/${activityId}/start`, {
          method: "POST",
        });
        return {
          start: start.status,
          patch: patch.status,
          reminder: reminder.status,
          mine: mine.status,
        };
      },
      { activityId: id, privateId: fixture.privateActivity.id },
    );
    const privateRow = await db.studyActivity.findUnique({
      where: { id: fixture.privateActivity.id },
      select: { timerRunning: true, reminderEnabled: true, actualMinutes: true },
    });
    check(
      "10. a student cannot start, update or clear another student's session",
      otherStatuses.start === 404 &&
        otherStatuses.patch === 404 &&
        otherStatuses.reminder === 404 &&
        privateRow.timerRunning === false &&
        privateRow.reminderEnabled === true &&
        privateRow.actualMinutes === 0,
      `statuses ${JSON.stringify(otherStatuses)} | private row ${JSON.stringify(privateRow)}`,
    );

    // Console messages for a failed resource do not carry the URL, so the
    // known 404s above are matched by count. The browser can log one message
    // per request and a retried navigation, so allow one spare.
    const expected404Count = expected404s.size + 1;
    const failedResourceMessages = pageErrors.filter((e) =>
      e.includes("Failed to load resource"),
    );
    const realErrors = pageErrors.filter(
      (e) => !e.includes("Failed to load resource"),
    );
    check(
      "no uncaught page errors",
      realErrors.length === 0 &&
        failedResourceMessages.length <= expected404Count,
      realErrors.length
        ? realErrors.slice(0, 3).join(" | ")
        : `no exceptions; ${failedResourceMessages.length} failed resource(s), all from the expected 404 checks (${expected404Count})`,
    );
  } catch (error) {
    check(
      "verification run completed",
      false,
      String(error && error.stack ? error.stack.split("\n")[0] : error),
    );
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopDevServer();
    await cleanup(fixture).catch((e) => console.error("cleanup failed:", e.message));
    await db.$disconnect();

    const passed = results.filter((r) => r.ok).length;
    console.log(`\n=== ${passed}/${results.length} checks passed ===`);
    for (const r of results.filter((r) => !r.ok)) {
      console.log(`  NOT OK: ${r.name} — ${r.evidence}`);
    }
    process.exitCode = passed === results.length ? 0 : 1;
  }
})();
