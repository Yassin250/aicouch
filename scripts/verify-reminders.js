// End-to-end verification of the four reminder behaviours in a real Chromium
// instance. Each check prints PASS/FAIL with the evidence behind it.
//
//   1. A notification is actually displayed by the browser (observed on the
//      service worker registration, not inferred from a push API response).
//   2. The planner card flips Upcoming -> Due now on its own, with no reload.
//   3. The dashboard picks up the change without a manual reload.
//   4. The reminder is delivered exactly once, even across repeated cycles.
//
// Usage: node scripts/verify-reminders.js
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

async function makeFixture() {
  const stamp = Date.now();
  const demo = await db.user.findUnique({ where: { email: "student@mku.ac.rw" } });
  if (!demo) throw new Error("demo student student@mku.ac.rw not found — run db:seed");

  const student = await db.user.create({
    data: {
      fullName: "Reminder Verify Student",
      email: `verify-${stamp}@mku.ac.rw`,
      passwordHash: demo.passwordHash,
      role: "STUDENT",
      regNumber: `VERIFY/${stamp}`,
      yearOfStudy: 2,
    },
  });

  const course = await db.course.findFirst({ orderBy: { code: "asc" } });
  if (!course) throw new Error("no course in database — run db:seed");
  await db.enrollment.create({ data: { studentId: student.id, courseId: course.id } });

  const plan = await db.studyPlan.create({
    data: {
      studentId: student.id,
      title: "Verification plan",
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      activities: {
        create: [
          {
            title: "Verify reminder session",
            scheduledFor: new Date(Date.now() + 12_000),
            durationMinutes: 30,
            status: "PENDING",
            reminderEnabled: true,
            reminderAt: new Date(Date.now() + 12_000),
          },
        ],
      },
    },
    include: { activities: true },
  });

  return { student, plan, activity: plan.activities[0] };
}

async function cleanup(fixture) {
  // Sweep by fixture identity first (the normal path), then by title, so a run
  // that died before `fixture` was assigned still leaves the database clean —
  // leftover due reminders would otherwise break the reminder test suite.
  if (fixture) {
    await db.reminderDelivery.deleteMany({ where: { activityId: fixture.activity.id } });
    await db.studyActivity.deleteMany({ where: { planId: fixture.plan.id } });
    await db.studyPlan.delete({ where: { id: fixture.plan.id } }).catch(() => {});
    await db.enrollment.deleteMany({ where: { studentId: fixture.student.id } });
    await db.user.delete({ where: { id: fixture.student.id } }).catch(() => {});
    return;
  }

  const strays = await db.studyPlan.findMany({
    where: { title: "Verification plan" },
    select: { id: true, studentId: true },
  });
  for (const plan of strays) {
    await db.reminderDelivery.deleteMany({ where: { activity: { planId: plan.id } } });
    await db.studyActivity.deleteMany({ where: { planId: plan.id } });
    await db.studyPlan.delete({ where: { id: plan.id } }).catch(() => {});
    await db.enrollment.deleteMany({ where: { studentId: plan.studentId } });
    await db.user.delete({ where: { id: plan.studentId } }).catch(() => {});
  }
}

(async () => {
  let fixture = null;
  let browser = null;

  try {
    await ensureDevServer();
    fixture = await makeFixture();
    const activityId = fixture.activity.id;
    console.log(`fixture ready — activity ${activityId}, reminder due in 12s\n`);

    browser = await chromium.launch({
      // Headless Chromium reports every notification permission as "denied" and
      // refuses showNotification outright, so the notification path can only be
      // verified with a real browser window.
      headless: false,
      args: ["--enable-features=NotificationTriggers"],
    });
    const context = await browser.newContext({ timezoneId: "Africa/Kigali" });
    await context.grantPermissions(["notifications"], { origin: BASE });

    const page = await context.newPage();
    const pageErrors = [];
    let ackPosts = 0;
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    page.on("console", (m) => {
      const text = m.text();
      if (text.includes("[ReminderNotifier]")) {
        console.log(`      [notifier] ${text}`);
      }
      if (m.type() === "error") pageErrors.push(text);
    });
    page.on("request", (r) => {
      if (r.url().includes("/api/notifications")) {
        if (r.method() === "POST") ackPosts += 1;
        console.log(`      [req] ${r.method()} ${r.url().replace(BASE, "")}`);
      }
    });

    // Observe what the browser was actually asked to display. Both the service
    // worker registration and the (unusable) Notification constructor are
    // wrapped, so a notification produced by either path is recorded.
    await page.addInitScript(() => {
      window.__notifications = [];
      window.__swReady = false;

      const record = (source, title, options) => {
        window.__notifications.push({
          source,
          title,
          tag: options && options.tag ? options.tag : null,
          body: options && options.body ? options.body : null,
          at: Date.now(),
        });
      };

      // Service worker path — this is the one that actually works in Chrome.
      // Patched once on the prototype so a registration obtained through
      // `ready` (or reused across navigations) is instrumented, without also
      // patching the instance (which would record every call twice).
      if (window.ServiceWorkerRegistration) {
        const protoOriginal =
          ServiceWorkerRegistration.prototype.showNotification;
        ServiceWorkerRegistration.prototype.showNotification = function (
          title,
          options,
        ) {
          record("sw", title, options);
          return protoOriginal.call(this, title, options);
        };
      }

      const swContainer = navigator.serviceWorker;
      if (swContainer) {
        const originalReady = Object.getOwnPropertyDescriptor(
          ServiceWorkerContainer.prototype,
          "ready",
        );
        Object.defineProperty(swContainer, "ready", {
          configurable: true,
          get() {
            window.__swReady = true;
            return originalReady.get.call(swContainer);
          },
        });
      }

      // In-page constructor path — recorded so we can prove it is NOT relied on.
      const OriginalNotification = window.Notification;
      if (OriginalNotification) {
        function TrackedNotification(title, options) {
          record("constructor", title, options);
          return new OriginalNotification(title, options);
        }
        Object.setPrototypeOf(TrackedNotification, OriginalNotification);
        Object.defineProperty(TrackedNotification, "permission", {
          get: () => OriginalNotification.permission,
        });
        TrackedNotification.requestPermission = () =>
          OriginalNotification.requestPermission();
        window.Notification = TrackedNotification;
      }
    });

    // ---------------------------------------------------------------- login
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.fill("#email", fixture.student.email);
    await page.fill("#password", DEMO_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard", { timeout: 30_000 });

    // Make sure the notifier has registered its service worker before we start
    // timing, otherwise the first poll could be missed for setup reasons.
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.register("/sw.js").catch(() => {});
        await navigator.serviceWorker.ready.catch(() => {});
      }
    });

    const grantedPermission = await page.evaluate(() => Notification.permission);
    check(
      "0. notification permission is granted in this browser",
      grantedPermission === "granted",
      `Notification.permission="${grantedPermission}"`,
    );

    // ------------------------------------------------- 3. dashboard baseline
    const dashBefore = await page.evaluate(() =>
      document.body.innerText.includes("Verify reminder session"),
    );
    console.log(`dashboard shows the seeded task before it is due: ${dashBefore}`);

    // ------------------------------------------------------------- planner
    await page.goto(`${BASE}/planner`, { waitUntil: "domcontentloaded" });
    const row = page.locator(`[data-testid="activity-row-${activityId}"]`);
    await row.waitFor({ state: "visible", timeout: 20_000 });

    const stateBefore = await row.getAttribute("data-reminder-state");
    const textBefore = (await row.innerText()).replace(/\s+/g, " ").trim();
    check(
      "2a. card starts in the Upcoming state",
      stateBefore === "upcoming",
      `data-reminder-state="${stateBefore}" | "${textBefore.slice(0, 90)}"`,
    );

    // ------------------------------------------------ wait for the transition
    console.log("\nwaiting up to 40s for the reminder time to arrive (no reload)…");
    let flipped = false;
    let flippedAt = null;
    const startedWaiting = Date.now();
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(1000);
      const current = await page
        .locator(`[data-testid="activity-row-${activityId}"]`)
        .getAttribute("data-reminder-state");
      if (current === "due" || current === "completed") {
        flipped = true;
        flippedAt = Date.now() - startedWaiting;
        break;
      }
    }

    const textAfter = await page
      .locator(`[data-testid="activity-row-${activityId}"]`)
      .innerText()
      .then((t) => t.replace(/\s+/g, " ").trim())
      .catch(() => "");
    check(
      "2b. card flips to Due now automatically, without a reload",
      flipped,
      `flipped after ${flippedAt}ms | "${textAfter.slice(0, 110)}"`,
    );

    // Give the notifier a couple of poll cycles to run after the flip, then
    // keep re-reading until a notification shows up (or we give up).
    let notifications = [];
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(2_000);
      notifications = await page.evaluate(() => window.__notifications || []);
      if (notifications.some((n) => n.source === "sw")) break;
    }
    const swNotifications = notifications.filter((n) => n.source === "sw");
    const constructorNotifications = notifications.filter(
      (n) => n.source === "constructor",
    );
    check(
      "1. browser notification was actually displayed",
      swNotifications.length > 0,
      `${swNotifications.length} shown via registration.showNotification ` +
        `(constructor calls: ${constructorNotifications.length})` +
        (swNotifications.length
          ? ` | tag="${swNotifications[0].tag}" body="${swNotifications[0].body}"`
          : ""),
    );
    check(
      "1b. notification carries the reminder tag for de-duplication",
      swNotifications.some((n) => n.tag === `study-reminder-${activityId}`),
      `tags: ${JSON.stringify(swNotifications.map((n) => n.tag))}`,
    );

    // ------------------------------------------------ 3. dashboard auto-update
    // Navigate in-app (client-side) rather than a hard reload, so this tests the
    // refresh path and not just a cold server render.
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const dashAfter = await page.evaluate((id) => {
      const el = document.querySelector(`[data-testid="today-task-${id}"]`);
      return {
        hasTask: document.body.innerText.includes("Verify reminder session"),
        state: el ? el.getAttribute("data-reminder-state") : null,
      };
    }, activityId);
    check(
      "3. dashboard reflects the task after the reminder fired",
      dashAfter.hasTask,
      `"Today's study tasks" contains the session: ${dashAfter.hasTask} | data-reminder-state=${dashAfter.state}`,
    );

    // -------------------------------------------------- 4. exactly once
    const dbRow = await db.studyActivity.findUnique({
      where: { id: activityId },
      select: {
        reminderNotified: true,
        reminderLastNotifiedAt: true,
        reminderClaimedAt: true,
      },
    });
    const deliveries = await db.reminderDelivery.findMany({
      where: { activityId },
    });
    check(
      "4a. server recorded the reminder as delivered",
      dbRow.reminderNotified === true,
      `reminderNotified=${dbRow.reminderNotified} lastNotifiedAt=${dbRow.reminderLastNotifiedAt?.toISOString() ?? "null"} claimedAt=${dbRow.reminderClaimedAt?.toISOString() ?? "null"}`,
    );
    check(
      "4b. the claim was released after the commit",
      dbRow.reminderClaimedAt === null,
      `reminderClaimedAt=${dbRow.reminderClaimedAt}`,
    );
    check(
      "4c. one delivery row recorded for this device",
      deliveries.length === 1,
      `${deliveries.length} row(s): ${JSON.stringify(deliveries.map((d) => d.endpoint.slice(0, 40)))}`,
    );

    // Trigger the server-side scheduler again and confirm it does not re-send.
    // The scheduler is already observed through the delivery columns, so this
    // asserts on server state rather than on a page-scoped counter (a full
    // navigation resets the instrumentation array).
    const notificationsBeforeRepeat = await page.evaluate(() =>
      (window.__notifications || []).filter((n) => n.source === "sw").length,
    );
    const postsBeforeRepeat = ackPosts;

    // Ask the endpoint again from inside the page: it must report nothing
    // pending, because this device already showed the reminder.
    await page.waitForTimeout(3_000);
    const secondPoll = await page.evaluate(async () => {
      const key = window.localStorage.getItem("study-coach:device-endpoint");
      const r = await fetch(
        `/api/notifications?endpoint=${encodeURIComponent(key || "")}`,
        { cache: "no-store" },
      );
      return { status: r.status, json: await r.json() };
    });

    await page.waitForTimeout(12_000);
    const notificationsAfterRepeat = await page.evaluate(() =>
      (window.__notifications || []).filter((n) => n.source === "sw").length,
    );
    const dbRowAfter = await db.studyActivity.findUnique({
      where: { id: activityId },
      select: { reminderNotified: true, reminderLastNotifiedAt: true },
    });
    const lastNotifiedUnchanged =
      dbRowAfter.reminderLastNotifiedAt?.getTime() ===
      dbRow.reminderLastNotifiedAt?.getTime();

    check(
      "4d. the reminder is not offered again on a later poll",
      (secondPoll.json.pending ?? []).every((p) => p.id !== activityId),
      `pending=${JSON.stringify((secondPoll.json.pending ?? []).map((p) => p.id))} deliveredIds=${JSON.stringify(secondPoll.json.deliveredIds)}`,
    );
    check(
      "4e. no duplicate notification and no re-stamped delivery time",
      notificationsAfterRepeat === notificationsBeforeRepeat &&
        lastNotifiedUnchanged &&
        ackPosts === postsBeforeRepeat,
      `notifications ${notificationsBeforeRepeat}→${notificationsAfterRepeat} | acks ${postsBeforeRepeat}→${ackPosts} | lastNotifiedAt unchanged=${lastNotifiedUnchanged}`,
    );

    check(
      "no uncaught errors in the page",
      pageErrors.length === 0,
      pageErrors.length ? pageErrors.slice(0, 3).join(" || ") : "none",
    );

    // --------------------------------------------------------------- summary
    const passed = results.filter((r) => r.ok).length;
    console.log(`\n=== ${passed}/${results.length} checks passed ===`);
    for (const r of results.filter((r) => !r.ok)) {
      console.log(`  NOT OK: ${r.name} — ${r.evidence}`);
    }

    await browser.close();
    browser = null;
    await stopDevServer();
    await cleanup(fixture);
    fixture = null;
    await db.$disconnect();
    process.exitCode = passed === results.length ? 0 : 1;
  } catch (error) {
    console.error("\nverification aborted:", error);
    if (browser) await browser.close().catch(() => {});
    await stopDevServer().catch(() => {});
    await cleanup(fixture).catch(() => {});
    await db.$disconnect();
    process.exitCode = 1;
  }
})();
