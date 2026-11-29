# In-App Notification Centre — implementation report

Date: 2026-11-29
Feature: a notification bell in the top navigation bar that receives study
reminders as they fall due, on any page, without a reload.
Nothing was deployed.

---

## 1. Existing notification architecture discovered

The project already had a mature **reminder delivery** system. Nothing in it was
replaced — the new centre is a second *surface* on the same events.

| Piece | Where | What it does |
|---|---|---|
| `StudyActivity` reminder fields | `prisma/schema.prisma` | `reminderEnabled`, `reminderAt`, `reminderNotified`, `reminderClaimedAt`, `reminderLastNotifiedAt` — when a reminder is due and whether it was delivered |
| `ReminderDelivery` | same | one row per (activity, device endpoint) — per-device de-duplication |
| `PushSubscription` | same | Web Push subscriptions (reminders with the tab closed) |
| `src/lib/reminder-state.ts` | pure | the single rule for Upcoming / Due now / Completed, `reminderHandled`, `pendingRemindersForDevice()` |
| `src/lib/push.ts` | server | `deliverDueReminders()` (claims a reminder atomically, pushes it), `acknowledgeDeviceReminder()` |
| `src/lib/push-scheduler.ts` | server | in-process interval that calls `deliverDueReminders()` every 15 s |
| `GET/POST /api/notifications` | API | what the open tab polls for reminders due on this device; POST acknowledges a shown notification |
| `POST/GET /api/push/send-due` | API | cron entry point for the same delivery |
| `public/sw.js` | service worker | shows pushed reminders, de-duplicates by tag, offers "Start studying" |
| `ReminderNotifier` | client | 15 s poll of `/api/notifications`, shows the browser notification, acknowledges after it is accepted |
| `ReminderProvider` | client | mounts the notifier once per signed-in session (all pages) |
| `useAutoRefresh` | client | 15 s `router.refresh()` loop so server components stay current |
| `PlannerStartAction` | client | consumes `/planner?start=<id>` and starts that session's **existing** timer |

**What did not exist:** a stored, per-student, read/unread notification record.
The reminder flags can say a reminder was *delivered*; they cannot say whether the
student has *read* it, they are overwritten by the next reminder on the same
session, and they are per-device rather than per-account. So the bell needed one
new table — everything else was reused.

**Real-time mechanism found:** polling (15 s), plus an in-page event bus
(`study-coach:reminder-delivered`, `study-coach:data-changed`). No WebSockets or
SSE in the project. The bell reuses that same 15 s cadence and the same events;
no new transport was introduced.

---

## 2. Implementation plan (as carried out)

1. One new model, `Notification`, unique on `(activityId, kind)` — the
   de-duplication guard lives in the database, not in a client flag.
2. One pure rule module, `src/lib/notification-centre.ts`: *when* a reminder
   becomes a notification, *what it says*, and the unread count.
3. One server module, `src/lib/notification-server.ts`: raise (idempotent
   `createMany … skipDuplicates`), list, mark one read, mark all read — every
   query scoped to one `studentId`.
4. One route, `GET/POST /api/notification-centre`.
5. Raise from the two places that already run: the existing `/api/notifications`
   poll (so it fills on every page) and `deliverDueReminders()` (so it fills even
   when the browser cannot show a system notification).
6. One client component, `NotificationBell`, mounted in the existing header.
7. Verification script driving the whole flow in a real browser.

---

## 3. Files changed

**New**
- `prisma/schema.prisma` — `Notification` model + two relations (see §4)
- `src/lib/notification-centre.ts` — pure rules
- `src/lib/notification-server.ts` — server-side queries
- `src/app/api/notification-centre/route.ts` — the API
- `src/components/notification-bell.tsx` — the bell and its panel
- `tests/notification-centre.test.ts` — 13 pure-rule tests
- `tests/notification-db.test.ts` — 8 database-level tests
- `scripts/verify-notification-centre.js` — 16-check browser verification

**Modified (small, additive)**
- `src/components/app-shell.tsx` — `<NotificationBell />` in the existing header
  row, students only. No other layout or styling change.
- `src/app/api/notifications/route.ts` — the existing 15 s poll also calls
  `raiseDueNotifications()`.
- `src/lib/push.ts` — `deliverDueReminders()` calls `raiseDueNotifications()`
  before pushing, so the bell works when push is not configured or refused.

Nothing else was touched: no dashboard redesign, no new card, no second timer,
no change to the planner, the timer or the service worker.

---

## 4. Database changes

One new table. Applied with the project's existing approach (`npm run db:push`,
i.e. `prisma db push`), which reported *"Your database is now in sync"*. Purely
additive — no existing column, index or row was altered.

```prisma
model Notification {
  id         String    @id @default(cuid())
  studentId  String
  kind       String    @default("STUDY_REMINDER")   // STUDY_REMINDER | SYSTEM
  title      String
  body       String
  href       String?                                // where a click goes
  activityId String?                                // the study session
  readAt     DateTime?
  createdAt  DateTime  @default(now())

  student  User           @relation(fields: [studentId], references: [id], onDelete: Cascade)
  activity StudyActivity? @relation(fields: [activityId], references: [id], onDelete: Cascade)

  @@unique([activityId, kind])      // de-duplication
  @@index([studentId, readAt])      // unread count
  @@index([studentId, createdAt])   // the list
}
```

`onDelete: Cascade` on both sides means deleting a student or a session cannot
leave an orphan notification behind.

---

## 5. How automatic detection works

`notificationForActivity(activity, now)` in `src/lib/notification-centre.ts` is
the only rule. A notification is raised **only** when all of these hold:

- `reminderEnabled` is true and `reminderAt` is set;
- `reminderAt` has arrived (`<= now`) — nothing is raised early;
- the session is not `DONE` or `SKIPPED`;
- the reminder was not already acted on (`timerRunning` is false and
  `actualMinutes` is 0 — the existing `reminderHandled` rule);
- the reminder is not older than the 6-hour window (same window the browser
  notifier uses, so an offline week does not produce a burst).

It deliberately does **not** look at `reminderNotified` or any per-device
record, so the bell works when the browser refused a notification, and turning
browser notifications off does not turn the bell off.

The rule is evaluated by `raiseDueNotifications(studentId)`, called from:

1. `GET /api/notification-centre` — the bell's own poll;
2. `GET /api/notifications` — the reminder notifier's poll that already runs on
   every signed-in page, so the bell fills even on a page that does not poll the
   centre directly;
3. `deliverDueReminders()` — the server scheduler, so a reminder is in the bell
   even if the tab is closed and Web Push is unavailable.

All three go through the same insert, which uses `createMany({ skipDuplicates:
true })` against `@@unique([activityId, kind])`. Two polls, two tabs, or the
scheduler and the open tab can therefore all run it and still leave exactly one
notification.

---

## 6. How the bell updates

- `NotificationBell` polls `GET /api/notification-centre` every 15 s (the
  project's existing cadence), on visibility change, and on the existing
  `study-coach:reminder-delivered` event.
- The response carries `{ unread, items }`; the badge renders `unread`
  (capped at "9+"), the panel renders the list.
- When the unread count grows, the bell also fires `announceDataChanged()` so the
  server components on the page re-read — the reminder flags changed with the
  notification.
- The panel shows unread rows highlighted with a dot, read rows plain, the
  relative time, and a per-row "mark as read" plus "mark all read". The empty
  state is a short "No notifications yet" block.
- Everything is stored, so the list and its read state survive a refresh and a
  logout.

---

## 7. How notifications connect to the Planner and the timer

A notification stores `href = /planner?start=<activityId>` and `activityId`.

Clicking it marks the notification read and navigates to that URL.
`PlannerStartAction` (built for the earlier reminder→timer work) consumes the
parameter once, strips it from the address bar, and POSTs
`/api/activities/:id/start` — the **existing** start endpoint, which is
idempotent and writes only `startedAt`/`timerRunning`. The row's timer then shows
the running clock and the planner's "Studied" column and the dashboard's "Time
studied" fill in from `actualMinutes` exactly as before.

So: one timer, one study session, one record of time. The planned duration is
preserved on the session and is never used as studied time.

---

## 8. Test and build results (all actually run)

| Command | Result |
|---|---|
| `node scripts/verify-notification-centre.js` (new) | **16/16 PASS** |
| `node scripts/verify-reminders.js` (existing) | **12/12 PASS** |
| `node scripts/verify-timer.js` (existing) | **22/22 PASS** |
| `node scripts/verify-reminder-timer.js` (existing) | **19/19 PASS** |
| `npm test` | **119/119 pass** (was 98; +21 new: 13 pure + 8 database) |
| `npx tsc --noEmit` | clean |
| `npx eslint src tests` | 16 errors, 2 warnings — **all pre-existing** (`react-hooks/set-state-in-effect` in admin/materials/chat-panel/modal/plan-dialog/app-shell line 94/etc.). None in the new files. |
| `npm run build` | `✓ Compiled successfully`; `/api/notification-centre` listed as a dynamic route |

What the new browser script proves, in order:

1. no notification exists before the reminder is due (bell `data-unread=0`,
   0 rows in the database);
2. the student navigates to `/materials`, and 15 s later the notification
   appears **without a reload** (`appeared after 15s on /materials`), with the
   body `BBICT1101 · scheduled for 15:06 · 45 min planned.`;
3. the badge reads `1`;
4. the list shows the title, message and time, marked unread;
5. clicking it opens `/planner?start=<id>` and the **existing** timer starts
   (`clock running=true`, `db timerRunning=true`);
6. no second timer or session is created (`running sessions=1`,
   `activities in plan=1`), the planned duration stays 45 and studied time stays 0;
7. clicking marks it read and the unread count drops to 0 with the badge gone;
8. after several poll cycles the reminder still has exactly one notification;
9. after a refresh the notification is still listed and still marked read;
10. "mark all read" is disabled when nothing is unread;
11. an unknown notification id returns 404 and starting another student's
    session returns 404; the list only ever contains this student's rows;
12. the service worker is registered and notification permission is granted —
    the existing browser path is intact.

---

## 9. Remaining limitations

- **Polling, not push to the page.** A new notification appears within ~15 s
  (immediately on a visibility change or a delivered reminder). There is no
  WebSocket/SSE, because the project has none and adding one was out of scope.
- **The list is capped at the 20 most recent** notifications; older rows stay in
  the database but are not returned. There is no "see all" page yet.
- **No delete/dismiss action.** Only read/unread state is stored.
- **The 6-hour window** means a reminder that fell due while the server was off
  for longer than that will not appear in the bell (the planner still shows it).
- **Pre-existing lint debt** (16 errors, 2 warnings) in files this feature does
  not touch, including one in `app-shell.tsx` at line 94 — the mobile-drawer
  `setState` in an effect, which predates this work.
- **`prisma generate` can fail with `EPERM` while a dev server is running** on
  Windows (the query engine DLL is locked). Stop the dev server first; that is
  what was done here.
