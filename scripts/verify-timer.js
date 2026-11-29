// End-to-end verification of study time tracking in a real Chromium instance.
//
// What it proves, in the running application rather than in a unit test:
//   1. Starting the timer records a start timestamp on the server.
//   2. Pausing saves the elapsed time to `actualMinutes`.
//   3. Reloading the page keeps the saved time (nothing resets to zero).
//   4. Resuming and pausing again ADDS to the saved time.
//   5. Completing saves the final total and marks the session DONE.
//   6. The planner displays the saved value (Planned / Studied / Status).
//   7. The dashboard "Time studied" equals the sum, with no manual reload.
//   8. Clicking Complete twice does not double-count.
//   9. Planned duration is never used as studied time.
//  10. A reminder falling due does not add study time.
//
// Runs headful because it must be a real browser; the timer itself does not
// need notification permission, so headless would also work, but staying
// consistent with verify-reminders.js keeps one launch mode.
//
// Usage: node scripts/verify-timer.js
//   Starts `npm run dev` automatically if port 3000 is not already serving.
const { chromium } = require("playwright");
const { spawn, execSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DEMO_PASSWORD = "Student@123";
const db = new PrismaClient();
let devServer = null;

/** Start `npm run dev` if nothing is already serving on port 3000. */
async function ensureDevServer() {
  try {
    const res = await fetch(`${BASE}/login`, {
      method: "HEAD",
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok || res.status === 401) return; // already up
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

  // Wait up to 60s for the server to accept connections.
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

  // Terminate the whole tree: shell -> npm.cmd -> next dev on Windows,
  // shell -> npm -> next on Unix. taskkill /T on Windows kills the tree.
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
    // ignore: process may already be gone
  }

  server.kill("SIGTERM");

  // Wait up to 10s for the port to be released.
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
  // "mm:ss" or "h:mm:ss"
  const parts = text.trim().split(":").map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

async function makeFixture() {
  const stamp = Date.now();
  const demo = await db.user.findUnique({ where: { email: "student@mku.ac.rw" } });
  if (!demo) throw new Error("demo student student@mku.ac.rw not found — run db:seed");

  const student = await db.user.create({
    data: {
      fullName: "Timer Verify Student",
      email: `verify-timer-${stamp}@mku.ac.rw`,
      passwordHash: demo.passwordHash,
      role: "STUDENT",
      regNumber: `VERIFY-TMR/${stamp}`,
      yearOfStudy: 2,
    },
  });

  const courses = await db.course.findMany({ orderBy: { code: "asc" }, take: 1 });
  if (!courses.length) throw new Error("no course in database — run db:seed");
  await db.enrollment.create({ data: { studentId: student.id, courseId: courses[0].id } });

  const plan = await db.studyPlan.create({
    data: {
      studentId: student.id,
      title: "Verification timer plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            title: "Verify timer session",
            // Slightly in the past so the row is "due" and easy to find.
            scheduledFor: new Date(Date.now() - 60_000),
            durationMinutes: 60,
            status: "PENDING",
          },
          {
            title: "Verify other session",
            scheduledFor: new Date(Date.now() - 30_000),
            durationMinutes: 45,
            status: "PENDING",
          },
        ],
      },
    },
    include: { activities: true },
  });

  return { student, plan, activity: plan.activities[0], other: plan.activities[1] };
}

async function cleanup(fixture) {
  if (fixture) {
    await db.reminderDelivery.deleteMany({ where: { activity: { planId: fixture.plan.id } } });
    await db.studyActivity.deleteMany({ where: { planId: fixture.plan.id } });
    await db.studyPlan.delete({ where: { id: fixture.plan.id } }).catch(() => {});
    await db.enrollment.deleteMany({ where: { studentId: fixture.student.id } });
    await db.user.delete({ where: { id: fixture.student.id } }).catch(() => {});
    return;
  }

  const strays = await db.studyPlan.findMany({
    where: { title: "Verification timer plan" },
    select: { id: true, studentId: true },
  });
  for (const plan of strays) {
    await db.studyActivity.deleteMany({ where: { planId: plan.id } });
    await db.studyPlan.delete({ where: { id: plan.id } }).catch(() => {});
    await db.enrollment.deleteMany({ where: { studentId: plan.studentId } });
    await db.user.delete({ where: { id: plan.studentId } }).catch(() => {});
  }
}

async function readActivity(id) {
  return db.studyActivity.findUnique({
    where: { id },
    select: { actualMinutes: true, timerRunning: true, startedAt: true, status: true },
  });
}

(async () => {
  let fixture = null;
  let browser = null;
  const saved = { afterFirstPause: 0, afterResume: 0, afterComplete: 0 };

  try {
    await ensureDevServer();
    fixture = await makeFixture();
    const id = fixture.activity.id;
    console.log(`fixture ready — activity ${id}, planned 60 min\n`);

    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({ timezoneId: "Africa/Kigali" });
    const page = await context.newPage();

    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") pageErrors.push(m.text());
    });
    page.on("request", (r) => {
      if (r.url().includes(`/api/activities/${id}`) && r.method() === "PATCH") {
        console.log(`      [req] PATCH ${r.url().replace(BASE, "")} ${r.postData() ?? ""}`);
      }
    });
    page.on("response", async (r) => {
      if (r.url().includes(`/api/activities/${id}`) && r.request().method() === "PATCH") {
        console.log(`      [res] ${r.status()} ${await r.text().catch(() => "")}`);
      }
    });

    // ---------------------------------------------------------------- login
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.fill("#email", fixture.student.email);
    await page.fill("#password", DEMO_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard", { timeout: 30_000 });

    // Baseline: nothing studied yet.
    const dashboardBefore = await page
      .locator('[data-testid="dashboard-time-studied"]')
      .innerText()
      .catch(() => "(missing)");
    check("dashboard starts at zero for a fresh account", dashboardBefore === "0m", `shows "${dashboardBefore}"`);

    // -------------------------------------------------------------- planner
    await page.goto(`${BASE}/planner`, { waitUntil: "domcontentloaded" });

    const row = page.locator(`[data-testid="activity-row-${id}"]`);
    await row.waitFor({ state: "visible", timeout: 30_000 });

    const plannedText = await page.locator(`[data-testid="planned-${id}"]`).innerText();
    const studiedBefore = await page.locator(`[data-testid="studied-${id}"]`).innerText();
    const statusBefore = await page.locator(`[data-testid="status-${id}"]`).innerText();
    check("planner shows planned duration", plannedText.includes("60"), plannedText);
    check("planner shows a studied figure", studiedBefore.includes("Studied:"), studiedBefore);
    check("planner shows session status", /Status:/.test(statusBefore), statusBefore);

    const clock = page.locator(`[data-testid="timer-clock-${id}"]`);
    await clock.waitFor({ state: "visible", timeout: 10_000 });

    // ----------------------------------------------------------- 1. start
    const t0 = Date.now();
    await page.locator(` [aria-label="Start timer"]`).nth(0).click({ trial: true }).catch(() => {});

    // The start button lives inside the row's timer widget.
    const startButton = row.locator('[aria-label="Start timer"]');
    await startButton.click();

    await page.waitForFunction(
      (activityId) => {
        const el = document.querySelector(`[data-testid="timer-clock-${activityId}"]`);
        return el && el.getAttribute("data-timer-running") === "true";
      },
      id,
      { timeout: 10_000 },
    );

    let dbAfterStart = null;
    for (let i = 0; i < 40; i += 1) {
      dbAfterStart = await readActivity(id);
      if (dbAfterStart.timerRunning && dbAfterStart.startedAt) break;
      await page.waitForTimeout(100);
    }
    check(
      "start records a start timestamp on the server",
      Boolean(dbAfterStart?.timerRunning && dbAfterStart?.startedAt),
      `timerRunning=${dbAfterStart?.timerRunning} startedAt=${dbAfterStart?.startedAt?.toISOString() ?? "null"}`,
    );
    check(
      "start does not invent study time",
      dbAfterStart?.actualMinutes === 0,
      `actualMinutes=${dbAfterStart?.actualMinutes}`,
    );

    // Let it run ~70 s so at least one whole minute is genuinely elapsed.
    const runSeconds = 70;
    let lastClock = 0;
    for (let i = 0; i < runSeconds; i += 1) {
      await page.waitForTimeout(1000);
      const text = await clock.innerText();
      const s = parseClock(text);
      if (s !== null) lastClock = s;
    }
    const wallClockElapsed = Math.round((Date.now() - t0) / 1000);
    check(
      "on-screen clock advances with real elapsed time",
      Math.abs(lastClock - wallClockElapsed) <= 3,
      `clock=${lastClock}s wall=${wallClockElapsed}s`,
    );

    // ------------------------------------------------------------ 2. pause
    await row.locator('[aria-label="Pause timer"]').click();

    let dbAfterPause = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterPause = await readActivity(id);
      if (!dbAfterPause.timerRunning) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(400);

    saved.afterFirstPause = dbAfterPause?.actualMinutes ?? -1;
    check(
      "pause saves the elapsed minutes to the database",
      saved.afterFirstPause >= 1 && dbAfterPause?.timerRunning === false,
      `actualMinutes=${saved.afterFirstPause} timerRunning=${dbAfterPause?.timerRunning}`,
    );
    check(
      "paused run clears the start timestamp",
      dbAfterPause?.startedAt === null,
      `startedAt=${dbAfterPause?.startedAt}`,
    );

    const studiedAfterPause = await page.locator(`[data-testid="studied-${id}"]`).innerText();
    check(
      "planner updates the studied figure after pause, without reload",
      studiedAfterPause === `Studied: ${saved.afterFirstPause}m`,
      `${studiedAfterPause} (expected Studied: ${saved.afterFirstPause}m)`,
    );

    // ------------------------------------------------- 3. reload persists
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`[data-testid="activity-row-${id}"]`).waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    const clockAfterReload = await page.locator(`[data-testid="timer-clock-${id}"]`).innerText();
    const persisted = parseClock(clockAfterReload);
    check(
      "reloading does not reset saved study time",
      persisted !== null && Math.floor(persisted / 60) === saved.afterFirstPause,
      `clock after reload = ${clockAfterReload} (expected ${saved.afterFirstPause}m)`,
    );
    const dbAfterReload = await readActivity(id);
    check(
      "database still holds the same total after a reload",
      dbAfterReload?.actualMinutes === saved.afterFirstPause,
      `actualMinutes=${dbAfterReload?.actualMinutes}`,
    );

    // -------------------------------------------------- 4. resume adds up
    const resumeRow = page.locator(`[data-testid="activity-row-${id}"]`);
    await resumeRow.locator('[aria-label="Start timer"]').click();
    await page.waitForTimeout(65_000);
    await resumeRow.locator('[aria-label="Pause timer"]').click();

    let dbAfterResume = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterResume = await readActivity(id);
      if (!dbAfterResume.timerRunning) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(400);

    saved.afterResume = dbAfterResume?.actualMinutes ?? -1;
    check(
      "resuming adds to the recorded time instead of restarting it",
      saved.afterResume >= saved.afterFirstPause + 1,
      `before=${saved.afterFirstPause} after=${saved.afterResume}`,
    );

    // -------------------------------------------------------- 5. complete
    const completeRow = page.locator(`[data-testid="activity-row-${id}"]`);
    await completeRow.locator('[aria-label="Start timer"]').click();
    await page.waitForTimeout(65_000);
    await completeRow.locator('[aria-label="Complete session"]').click();

    let dbAfterComplete = null;
    for (let i = 0; i < 60; i += 1) {
      dbAfterComplete = await readActivity(id);
      if (dbAfterComplete.status === "DONE" && !dbAfterComplete.timerRunning) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(600);

    saved.afterComplete = dbAfterComplete?.actualMinutes ?? -1;
    check(
      "completing saves the final total and the DONE status",
      dbAfterComplete?.status === "DONE" &&
        saved.afterComplete >= saved.afterResume + 1 &&
        dbAfterComplete?.timerRunning === false,
      `status=${dbAfterComplete?.status} actualMinutes=${saved.afterComplete} (before complete=${saved.afterResume})`,
    );
    check(
      "completing does not substitute the planned duration",
      saved.afterComplete !== 60,
      `actualMinutes=${saved.afterComplete}, planned=60`,
    );

    const statusAfter = await page.locator(`[data-testid="status-${id}"]`).innerText();
    const studiedAfter = await page.locator(`[data-testid="studied-${id}"]`).innerText();
    check(
      "planner shows Completed and the saved studied time",
      statusAfter.includes("Completed") && studiedAfter === `Studied: ${saved.afterComplete}m`,
      `${statusAfter} | ${studiedAfter}`,
    );

    // ------------------------------------------- 6. dashboard, no reload
    // Navigate away and back is not allowed as "proof" — instead switch to the
    // dashboard tab the way a student would, then wait for the poll. The value
    // must appear without a manual browser refresh.
    await page.keyboard.press("Escape").catch(() => {});
    const dashHref = await page.locator('a[href="/dashboard"]').first().getAttribute("href").catch(() => null);
    if (dashHref) {
      await Promise.all([
        page.waitForURL("**/dashboard", { timeout: 20_000 }),
        page.locator('a[href="/dashboard"]').first().click(),
      ]);
    } else {
      await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    }
    await page.locator('[data-testid="dashboard-time-studied"]').waitFor({ timeout: 20_000 });

    const expectedLabel = (() => {
      const h = Math.floor(saved.afterComplete / 60);
      const m = saved.afterComplete % 60;
      return h === 0 ? `${m}m` : `${h}h ${m}m`;
    })();

    let dashboardText = "";
    for (let i = 0; i < 40; i += 1) {
      dashboardText = await page.locator('[data-testid="dashboard-time-studied"]').innerText();
      if (dashboardText === expectedLabel) break;
      await page.waitForTimeout(250);
    }
    check(
      "dashboard shows the total actually recorded",
      dashboardText === expectedLabel,
      `shows "${dashboardText}", expected "${expectedLabel}" (sum of actualMinutes)`,
    );
    check(
      "dashboard total is not the planned total",
      dashboardText !== "1h 45m" && dashboardText !== "1h 0m" && dashboardText !== "60m",
      `shows "${dashboardText}" — planned duration for this fixture is 60 + 45 = 105 min`,
    );

    // --------------------------------- 7. dashboard updates with no refresh
    // Mutate the session server-side and wait for the poll. If the dashboard is
    // reading fresh data this must appear on its own.
    await db.studyActivity.update({
      where: { id: fixture.other.id },
      data: { actualMinutes: 7 },
    });
    const expectedAfterMutation = (() => {
      const total = saved.afterComplete + 7;
      const h = Math.floor(total / 60);
      const m = total % 60;
      return h === 0 ? `${m}m` : `${h}h ${m}m`;
    })();

    let autoText = "";
    for (let i = 0; i < 120; i += 1) {
      autoText = await page.locator('[data-testid="dashboard-time-studied"]').innerText();
      if (autoText === expectedAfterMutation) break;
      await page.waitForTimeout(250);
    }
    check(
      "dashboard picks up new study time without a manual refresh",
      autoText === expectedAfterMutation,
      `shows "${autoText}", expected "${expectedAfterMutation}" within ~30s (no reload performed)`,
    );

    // --------------------------------------- 8. double complete is a no-op
    const totalBeforeDouble = await db.studyActivity.aggregate({
      where: { plan: { studentId: fixture.student.id } },
      _sum: { actualMinutes: true },
    });

    // Replay the exact request the Complete button sends, twice.
    await db.studyActivity.update({
      where: { id: fixture.activity.id },
      data: { status: "PENDING" },
    });
    const replay = await page.evaluate(async (activityId) => {
      const post = () =>
        fetch(`/api/activities/${activityId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stop: true, status: "DONE", knownMinutes: 0 }),
        }).then((r) => r.json());
      const a = await post();
      const b = await post();
      return { a, b };
    }, fixture.activity.id);

    const totalAfterDouble = await db.studyActivity.aggregate({
      where: { plan: { studentId: fixture.student.id } },
      _sum: { actualMinutes: true },
    });
    check(
      "repeating Complete does not double-count time",
      totalBeforeDouble._sum.actualMinutes === totalAfterDouble._sum.actualMinutes,
      `before=${totalBeforeDouble._sum.actualMinutes} after=${totalAfterDouble._sum.actualMinutes} (two identical completes: ${replay.a?.activity?.actualMinutes}, ${replay.b?.activity?.actualMinutes})`,
    );

    // ------------------------------------------------- 9. reminder is inert
    const beforeReminder = await db.studyActivity.aggregate({
      where: { plan: { studentId: fixture.student.id } },
      _sum: { actualMinutes: true },
    });
    await db.studyActivity.update({
      where: { id: fixture.other.id },
      data: {
        reminderEnabled: true,
        reminderAt: new Date(Date.now() - 1000),
        reminderNotified: true,
      },
    });
    // Force a planner render; a due reminder must not add study time.
    await page.goto(`${BASE}/planner`, { waitUntil: "domcontentloaded" });
    await page.locator(`[data-testid="activity-row-${fixture.other.id}"]`).waitFor({ state: "visible" });
    await page.waitForTimeout(1500);

    const afterReminder = await db.studyActivity.aggregate({
      where: { plan: { studentId: fixture.student.id } },
      _sum: { actualMinutes: true },
    });
    const otherRow = await readActivity(fixture.other.id);
    check(
      "a due reminder does not add study time",
      beforeReminder._sum.actualMinutes === afterReminder._sum.actualMinutes &&
        otherRow?.actualMinutes === 7,
      `total before=${beforeReminder._sum.actualMinutes} after=${afterReminder._sum.actualMinutes}, reminded session still ${otherRow?.actualMinutes}m`,
    );

    check("no uncaught page errors", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | ") || "none");
  } catch (error) {
    check("verification run completed", false, String(error && error.stack ? error.stack.split("\n")[0] : error));
  } finally {
    if (browser) await browser.close().catch(() => {});
    stopDevServer();
    await cleanup(fixture).catch((e) => console.error("cleanup failed:", e.message));
    await db.$disconnect();

    const passed = results.filter((r) => r.ok).length;
    console.log(`\n=== ${passed}/${results.length} checks passed ===`);
    process.exitCode = passed === results.length ? 0 : 1;
  }
})();
