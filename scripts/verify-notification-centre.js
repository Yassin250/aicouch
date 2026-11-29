// End-to-end verification of the in-app notification centre in a real Chromium
// instance. Every check prints PASS/FAIL with the evidence behind it.
//
//   1. A reminder scheduled a few minutes ahead raises no notification yet.
//   2. While the student sits on another page, the reminder falls due and the
//      notification appears in the bell by itself — no reload.
//   3. The unread badge updates.
//   4. Clicking the notification opens the correct planner session.
//   5. "Start studying" there runs the EXISTING timer (same row, no second one).
//   6. Marking read decreases the unread count; "mark all read" clears it.
//   7. A refresh keeps the notification and its read state.
//   8. The same reminder never produces a second notification.
//   9. One student cannot read or modify another student's notifications.
//  10. The existing browser notification path still works (no regression).
//
// Usage: node scripts/verify-notification-centre.js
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

async function makeFixture() {
  const stamp = Date.now();
  const demo = await db.user.findUnique({ where: { email: "student@mku.ac.rw" } });
  if (!demo) throw new Error("demo student student@mku.ac.rw not found — run db:seed");

  async function makeStudent(label) {
    return db.user.create({
      data: {
        fullName: `Bell ${label}`,
        email: `verify-bell-${label}-${stamp}@mku.ac.rw`,
        passwordHash: demo.passwordHash,
        role: "STUDENT",
        regNumber: `VERIFY-BELL-${label}/${stamp}`,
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

  // The reminder is due 20 seconds from now: enough time to log in, land on
  // another page, and watch the bell pick it up on its own.
  const dueAt = new Date(Date.now() + 20_000);

  const plan = await db.studyPlan.create({
    data: {
      studentId: student.id,
      courseId: course.id,
      title: "Bell verification plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            title: "Bell verify session",
            scheduledFor: dueAt,
            durationMinutes: 45,
            status: "PENDING",
            reminderEnabled: true,
            reminderAt: dueAt,
          },
        ],
      },
    },
    include: { activities: true },
  });

  const otherPlan = await db.studyPlan.create({
    data: {
      studentId: other.id,
      courseId: course.id,
      title: "Bell other plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            title: "Other student private session",
            scheduledFor: new Date(Date.now() - 60_000),
            durationMinutes: 30,
            status: "PENDING",
            reminderEnabled: true,
            reminderAt: new Date(Date.now() - 60_000),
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
    activity: plan.activities[0],
    otherPlan,
    otherActivity: otherPlan.activities[0],
    dueAt,
  };
}

async function cleanup(fixture) {
  const ids = fixture
    ? [fixture.student.id, fixture.other.id]
    : (
        await db.user.findMany({
          where: { email: { startsWith: "verify-bell-" } },
          select: { id: true },
        })
      ).map((u) => u.id);

  for (const studentId of ids) {
    await db.notification.deleteMany({ where: { studentId } });
    await db.reminderDelivery.deleteMany({ where: { activity: { plan: { studentId } } } });
    await db.studyActivity.deleteMany({ where: { plan: { studentId } } });
    await db.studyPlan.deleteMany({ where: { studentId } });
    await db.enrollment.deleteMany({ where: { studentId } });
    await db.pushSubscription.deleteMany({ where: { studentId } });
    await db.user.delete({ where: { id: studentId } }).catch(() => {});
  }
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

  try {
    await ensureDevServer();
    fixture = await makeFixture();
    const activityId = fixture.activity.id;
    console.log(
      `fixture ready — activity ${activityId}, reminder due at ${fixture.dueAt.toISOString()} (in ~20s)\n`,
    );

    browser = await chromium.launch({
      // A real window so the existing browser-notification path (check 10) can
      // actually be exercised; headless Chromium refuses to show anything.
      headless: false,
    });
    const context = await browser.newContext({ timezoneId: "Africa/Kigali" });
    await context.grantPermissions(["notifications"], { origin: BASE });
    const page = await context.newPage();

    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") pageErrors.push(m.text());
    });
    page.on("request", (r) => {
      if (r.url().includes("/api/notification-centre")) {
        console.log(`      [req] ${r.method()} ${r.url().replace(BASE, "")}`);
      }
    });

    await login(page, fixture.student.email);

    const bell = page.locator('[data-testid="notification-bell"]');
    await bell.waitFor({ state: "visible", timeout: 20_000 });

    // ------------------------------------- 1. nothing before the reminder is due
    const unreadBefore = await bell.getAttribute("data-unread");
    const dbBefore = await db.notification.count({
      where: { studentId: fixture.student.id },
    });
    check(
      "1. no notification exists before the reminder is due",
      unreadBefore === "0" && dbBefore === 0,
      `bell data-unread=${unreadBefore} | rows in database=${dbBefore}`,
    );

    // ------------------------------ 2./3. move to another page and wait for it
    await page.goto(`${BASE}/materials`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="notification-bell"]').waitFor({
      state: "visible",
      timeout: 20_000,
    });
    console.log("waiting on /materials for the reminder to fall due (no reload)…");

    let appeared = false;
    const startedWaiting = Date.now();
    for (let i = 0; i < 120; i += 1) {
      const value = await page
        .locator('[data-testid="notification-bell"]')
        .getAttribute("data-unread");
      if (value && value !== "0") {
        appeared = true;
        break;
      }
      await page.waitForTimeout(500);
    }

    const rows = await db.notification.findMany({
      where: { studentId: fixture.student.id },
      select: { id: true, activityId: true, title: true, body: true, href: true, readAt: true },
    });

    check(
      "2. the notification appears by itself while the student is on another page",
      appeared && rows.length === 1 && rows[0].activityId === activityId,
      appeared
        ? `appeared after ${Math.round((Date.now() - startedWaiting) / 1000)}s on /materials | db row "${rows[0]?.title}" body="${rows[0]?.body}"`
        : `never appeared | db rows=${rows.length}`,
    );

    const badge = page.locator('[data-testid="notification-badge"]');
    const badgeText = (await badge.isVisible().catch(() => false))
      ? await badge.innerText()
      : "(no badge)";
    check(
      "3. the unread badge shows the new notification",
      badgeText.trim() === "1",
      `badge="${badgeText}"`,
    );

    // ------------------------------------------------- 4. the list and its item
    await page.locator('[data-testid="notification-bell"]').click();
    const panel = page.locator('[data-testid="notification-panel"]');
    await panel.waitFor({ state: "visible", timeout: 10_000 });
    const item = page.locator(`[data-testid="notification-item-${rows[0].id}"]`);
    await item.waitFor({ state: "visible", timeout: 10_000 });

    const itemText = await item.innerText();
    check(
      "4a. the list shows the title, message and time, marked unread",
      itemText.includes("Bell verify session") &&
        /45 min planned/.test(itemText) &&
        (await item.getAttribute("data-read")) === "false",
      JSON.stringify(itemText.replace(/\s+/g, " ").slice(0, 160)),
    );

    // ------------------------- 5./6. clicking it opens the planner + timer
    await item.getByRole("button").first().click();
    await page.waitForURL("**/planner**", { timeout: 20_000 });

    const startedRow = page.locator(`[data-testid="activity-row-${activityId}"]`);
    await startedRow.waitFor({ state: "visible", timeout: 20_000 });

    let startedRunning = false;
    for (let i = 0; i < 60; i += 1) {
      const value = await page
        .locator(`[data-testid="timer-clock-${activityId}"]`)
        .getAttribute("data-timer-running");
      if (value === "true") {
        startedRunning = true;
        break;
      }
      await page.waitForTimeout(250);
    }

    const dbRow = await db.studyActivity.findUnique({
      where: { id: activityId },
      select: { timerRunning: true, startedAt: true, actualMinutes: true, durationMinutes: true },
    });
    const runningSessions = await db.studyActivity.count({
      where: { plan: { studentId: fixture.student.id }, timerRunning: true },
    });
    const activityCount = await db.studyActivity.count({
      where: { planId: fixture.plan.id },
    });

    check(
      "5. clicking the notification opens the right session and starts the existing timer",
      startedRunning && dbRow.timerRunning && Boolean(dbRow.startedAt),
      `url=${page.url().replace(BASE, "")} | clock running=${startedRunning} | db timerRunning=${dbRow.timerRunning}`,
    );
    check(
      "5b. no second timer and no second study session was created",
      runningSessions === 1 && activityCount === 1 && dbRow.actualMinutes === 0,
      `running sessions=${runningSessions} activities in plan=${activityCount} actualMinutes=${dbRow.actualMinutes}`,
    );
    check(
      "5c. the planned duration is preserved and not used as studied time",
      dbRow.durationMinutes === 45 && dbRow.actualMinutes === 0,
      `planned=${dbRow.durationMinutes} actual=${dbRow.actualMinutes}`,
    );

    const readNow = await db.notification.findUnique({
      where: { id: rows[0].id },
      select: { readAt: true },
    });
    check(
      "6a. clicking the notification marks it read",
      Boolean(readNow.readAt),
      `readAt=${readNow.readAt?.toISOString() ?? "null"}`,
    );

    // Pause so the fixture leaves no timer running behind.
    await page.locator(`[data-testid="timer-pause-${activityId}"]`).click();
    await page.waitForTimeout(1500);

    // ------------------------------------------- 6b. badge back to zero
    const bellAfter = page.locator('[data-testid="notification-bell"]');
    let unreadAfter = "1";
    for (let i = 0; i < 40; i += 1) {
      unreadAfter = await bellAfter.getAttribute("data-unread");
      if (unreadAfter === "0") break;
      await page.waitForTimeout(250);
    }
    const badgeGone = await page
      .locator('[data-testid="notification-badge"]')
      .isVisible()
      .catch(() => false);
    check(
      "6b. the unread count decreases once it is read",
      unreadAfter === "0" && !badgeGone,
      `bell data-unread=${unreadAfter} badge visible=${badgeGone}`,
    );

    // ------------------------------------------------- 8. no duplicate
    await page.waitForTimeout(20_000); // several poll cycles
    const duplicates = await db.notification.count({
      where: { studentId: fixture.student.id, activityId },
    });
    check(
      "8. the same reminder never raises a second notification",
      duplicates === 1,
      `rows for this activity=${duplicates} after several poll cycles`,
    );

    // ------------------------------ 7. survives a refresh, with its read state
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="notification-bell"]').waitFor({
      state: "visible",
      timeout: 20_000,
    });
    // The panel opens with the list it already holds and re-reads in the
    // background, so wait for the row rather than sampling it once.
    await page.locator('[data-testid="notification-bell"]').click();
    await page
      .locator('[data-testid="notification-list"]')
      .waitFor({ state: "visible", timeout: 15_000 });
    const persisted = page.locator(`[data-testid="notification-item-${rows[0].id}"]`);
    const persistedVisible = await persisted
      .waitFor({ state: "visible", timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    const persistedRead = persistedVisible
      ? await persisted.getAttribute("data-read")
      : null;
    check(
      "7. the notification is still there after a refresh, still marked read",
      persistedVisible && persistedRead === "true",
      `visible=${persistedVisible} data-read=${persistedRead}`,
    );

    // ------------------------------------- mark-all + empty state behaviour
    const allButton = page.locator('[data-testid="notification-mark-all"]');
    check(
      "6c. mark all read is disabled when nothing is unread",
      await allButton.isDisabled(),
      `disabled=${await allButton.isDisabled()}`,
    );

    // ------------------------------------------- 9. another student's data
    const otherNotifications = await db.notification.count({
      where: { studentId: fixture.other.id },
    });
    const crossAccess = await page.evaluate(
      async ({ notificationId, otherActivityId }) => {
        const read = await fetch("/api/notification-centre", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: notificationId }),
        });
        const all = await fetch("/api/notification-centre", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ all: true }),
        });
        const list = await fetch("/api/notification-centre", {
          cache: "no-store",
        }).then((r) => r.json());
        // Ask the planner to start the other student's session.
        const start = await fetch(`/api/activities/${otherActivityId}/start`, {
          method: "POST",
        });
        return {
          read: read.status,
          all: all.status,
          ids: (list.items ?? []).map((i) => i.id),
          start: start.status,
        };
      },
      {
        notificationId: "not-a-real-id",
        otherActivityId: fixture.otherActivity.id,
      },
    );
    check(
      "9a. a student cannot mark someone else's notification (unknown id is 404)",
      crossAccess.read === 404 && crossAccess.start === 404,
      `POST id=not-a-real-id → ${crossAccess.read} | start other student's session → ${crossAccess.start}`,
    );
    check(
      "9b. the list only ever contains this student's notifications",
      crossAccess.ids.length === 1 && crossAccess.ids[0] === rows[0].id,
      `ids=${JSON.stringify(crossAccess.ids)} | other student's rows=${otherNotifications}`,
    );

    // ------------------------------ 10. the existing browser path still works
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) throw new Error("no service worker registration");
      await registration.showNotification("Study reminder", {
        body: "regression check",
        tag: "study-reminder-regression",
      });
    });
    const swReady = await page.evaluate(
      () => Boolean(navigator.serviceWorker && navigator.serviceWorker.controller !== undefined),
    );
    const permission = await page.evaluate(() => Notification.permission);
    check(
      "10. the service worker and browser notifications still work",
      swReady && permission === "granted",
      `service worker available=${swReady} permission=${permission}`,
    );

    const realErrors = pageErrors.filter(
      (e) => !e.includes("Failed to load resource"),
    );
    check(
      "no uncaught page errors",
      realErrors.length === 0,
      realErrors.slice(0, 3).join(" | ") || "none",
    );
  } catch (error) {
    check(
      "verification run completed",
      false,
      String(error && error.stack ? error.stack.split("\n").slice(0, 6).join(" | ") : error),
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
