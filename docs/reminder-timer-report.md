# Reminders → Study Timer: implementation report

Date: 2026-11-29
Scope: connect the existing Study Planner reminders with the existing Study Timer.
Nothing was deployed.

---

## 1. Architecture as it stood, and how the pieces now fit

```
prisma/schema.prisma
  User ─< StudyPlan ─< StudyActivity ─< ReminderDelivery
                         │  scheduledFor, durationMinutes, status, completedAt
                         │  actualMinutes, startedAt, timerRunning
                         │  reminderEnabled, reminderAt, reminderNotified, reminderClaimedAt
                         ▼
src/lib/study-timer.ts            pure timer arithmetic (start/stop/clamp/live seconds)
src/lib/activity-update.ts        NEW — the single place that turns intent into a DB update
src/lib/study-activity-server.ts  settleActivities() (bank abandoned runs), totalStudyMinutes()
src/lib/reminder-state.ts         pure reminder state (Upcoming / Due now / Missed / Completed)

Routes
  PATCH /api/activities/:id            timer intent + completion   → activity-update.ts
  POST  /api/activities/:id/start      NEW — "Start studying"      → activity-update.ts
  POST/PATCH/DELETE /api/activities/:id/reminder   reminder + planned duration
  GET   /api/activities                timeline rows (planner)
  GET/POST /api/notifications          due reminders for a device
  POST  /api/push/send-due             scheduled push

UI
  planner page → StudyTimeline → StudyTimer (the one timer), ReminderButton → ReminderDialog
  planner page → PlannerStartAction  NEW — honours ?start=<id>
  ReminderNotifier                   in-page banner + service-worker notifications
```

**The key idea:** there is still exactly **one** timer, one session row and one
recorded-time column (`StudyActivity.actualMinutes`). A reminder does not get its
own timer; it opens the run of the session it belongs to.

The two write paths (`PATCH /api/activities/:id` and
`POST /api/activities/:id/start`) both call the same pure function
`buildActivityUpdate()`, so a session started from a reminder cannot behave
differently from one started from the planner's play button.

---

## 2. Problems found and their root causes

| # | Symptom | Root cause |
|---|---|---|
| 1 | Time studied could be lost or double-counted | The client sent an absolute `actualMinutes`; the server stored it. A stale tab or a retried request overwrote the real total. |
| 2 | Reminders and the timer were unrelated | `StudyActivity` had a reminder and a timer, but no way to go from "this reminder is due" to "start timing this session". A reminder could fall due and nothing recorded study. |
| 3 | No notion of "planned study duration" | `durationMinutes` existed but the reminder dialog never set or showed it, and the reminder endpoint ignored it. |
| 4 | "Start studying" could open a second run | No idempotent start: a double click or a second tab could reset `startedAt`, wiping elapsed time. |
| 5 | Starting from outside the timer widget left the row showing ▶ | `StudyTimer` seeds its state from props on first render only; a start done elsewhere did not tell the widget. |
| 6 | The planner's "Planned" figure did not update after saving a reminder | The dialog refreshed only the client timeline list; the planned figure is rendered by the server component. |
| 7 | A reminder that was already being timed still counted as pending | `reminder-state.ts` knew nothing about the timer. |

---

## 3. What was implemented

1. **`src/lib/activity-update.ts` (new)** — one pure function, `buildActivityUpdate(activity, intent, now)`, shared by both routes. Invariants:
   - `actualMinutes` is derived **only** from server timestamps; a client total is never stored as-is.
   - `start` is idempotent: a running run is left running (same `startedAt`, same total).
   - `stop` banks elapsed time; the optional `knownMinutes` floor is capped by the timestamp ceiling.
   - `status: "DONE"` banks time, clears the reminder and cannot run twice.
   - Re-opening a `DONE` session keeps its banked time.
2. **`PATCH /api/activities/:id`** rewritten on top of that function, inside a transaction, with an **optimistic guard** (`updateMany` on `actualMinutes` + `timerRunning` + `startedAt`) so two concurrent requests cannot both bank time. Returns `applied / banked / started / alreadyRunning`.
3. **`POST /api/activities/:id/start` (new)** — "Start studying". Same ownership check (`plan.studentId`), same rules, 404 for another student's session, 409 for a finished one.
4. **Planned duration** — the reminder dialog has a "Planned study duration" select; it is saved through the existing reminder endpoint (`durationMinutes`, 5–600). It is stored on the session and shown as "Planned: N min". It is **never** used as studied time.
5. **Start studying from a reminder** — a "Start studying" action in the reminder dialog, a "Start studying" chip on a due row, and a service-worker notification action. All of them open `/planner?start=<id>`, which `PlannerStartAction` consumes once (the parameter is stripped from the URL) and turns into a `POST .../start`.
6. **`StudyTimer`** gained `onStarted` and `data-testid` attributes; `StudyTimeline` adopts the started run into the row and remounts the widget with a fresh key, so the clock starts from the server's `startedAt`.
7. **`reminder-state.ts`** gained `reminderHandled` (true when the timer is running or time is banked); handled reminders are no longer offered as pending. The card itself stays "Due now", so nothing silently disappears.
8. **Dashboard and Planner** were not redesigned and gained no new cards. They read the same `actualMinutes` they already read, through the same `settleActivities()` / `totalStudyMinutes()` helpers.

---

## 4. Files changed

New:
- `src/lib/activity-update.ts`
- `src/app/api/activities/[id]/start/route.ts`
- `src/components/planner-start-action.tsx`
- `tests/reminder-timer-link.test.ts` (pure rules)
- `tests/reminder-timer-db.test.ts` (database level)
- `scripts/verify-reminder-timer.js` (end-to-end browser verification)

Modified:
- `src/app/api/activities/[id]/route.ts`
- `src/app/api/activities/[id]/reminder/route.ts` (planned duration)
- `src/app/(app)/planner/page.tsx` (mounts `PlannerStartAction`)
- `src/components/study-timer.tsx`, `study-timeline.tsx`
- `src/components/reminder-dialog.tsx`, `reminder-notifier.tsx`
- `src/lib/reminder-state.ts`
- `src/app/api/notifications/route.ts` (sends the planned duration)
- `public/sw.js` (notification action + click routing)

---

## 5. Database changes

**None required.** `durationMinutes`, `actualMinutes`, `startedAt`, `timerRunning`,
`reminderEnabled`, `reminderAt`, `reminderNotified` and `reminderClaimedAt` already
exist on `StudyActivity`. No migration, no `db:push`, no destructive change.

---

## 6. Verification actually run

| Check | Result |
|---|---|
| `node scripts/verify-reminder-timer.js` (new, real Chromium) | **19/19** |
| `node scripts/verify-timer.js` (existing) | **22/22** |
| `node scripts/verify-reminders.js` (existing) | **12/12** |
| `npm test` | **98/98** (was 79; +19 new) |
| `npx tsc --noEmit` | clean |
| `npx eslint src tests` | 16 errors / 2 warnings — **all pre-existing** (`react-hooks/set-state-in-effect` in admin, materials, chat-panel, modal, plan-dialog, upload-material-dialog, …). None in the files changed here. |
| `npm run build` | `✓ Compiled successfully` |

The new browser script proves, in order:
1. a reminder is saved with its planned duration, and the planner shows it;
2. "Start studying" starts **that** session's existing timer;
3. starting records no study time by itself, and creates no second session;
4. pause banks the elapsed time, resume adds to it, a refresh loses nothing;
5. finishing saves the final total and completes the session;
6. the Planner and the Dashboard both show the recorded minutes (3m), not the planned 45;
7. replaying completion does not double-count;
8. a reminder that fell due but was never started adds no study time;
9. a second student gets 404 on start/update/delete of another student's session;
10. no uncaught page errors.

---

## 7. Remaining issues

- **Pre-existing lint debt** (16 errors) in files untouched by this work; not fixed, as the fix would be unrelated refactoring.
- **Runs in progress are not counted** in the Planner/Dashboard total until paused or completed. This is deliberate — the totals come from `actualMinutes`, and a live run has no saved value yet.
- **The clock is minute-resolution.** A session shorter than a minute banks 0 minutes by design; the timer displays seconds but records minutes.
- **Notification actions need a browser that supports them**; where it does not, the notification still opens the planner and the row's own "Start studying" chip is available.
