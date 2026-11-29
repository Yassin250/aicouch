import { CalendarDays, CheckCircle2, Clock, Target } from "lucide-react";

import { requireStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { getAccessibleCourses } from "@/lib/courses";
import { settleActivities } from "@/lib/study-activity-server";
import { formatStudyTime } from "@/lib/study-timer";
import { PlanDialog } from "@/components/plan-dialog";
import { ReminderTestButton } from "@/components/reminder-test-button";
import { StudyTimeline } from "@/components/study-timeline";
import { PlannerStartAction } from "@/components/planner-start-action";
import { DeletePlanButton } from "@/components/activity-list";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Study Planner" };

function startOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfWeek(date: Date) {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  d.setHours(23, 59, 59, 999);
  return d;
}

export default async function PlannerPage() {
  const user = await requireStudent();

  const [courses, plans, recommendations] = await Promise.all([
    getAccessibleCourses(user),
    db.studyPlan.findMany({
      where: { studentId: user.id },
      include: {
        course: { select: { code: true } },
        activities: { orderBy: { scheduledFor: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.recommendation.findMany({
      where: { studentId: user.id, status: "NEW" },
      orderBy: { priority: "desc" },
      take: 8,
      select: { topic: true },
    }),
  ]);

  const now = new Date();
  const allActivities = await settleActivities(
    plans.flatMap((plan) => plan.activities),
    now.getTime(),
  );

  const completed = allActivities.filter(
    (activity) => activity.status === "DONE",
  ).length;

  const weekStart = startOfWeek(now);
  const weekEnd = endOfWeek(now);
  const thisWeek = allActivities.filter((activity) => {
    const date = new Date(activity.scheduledFor);
    return (
      activity.status !== "DONE" && date >= weekStart && date <= weekEnd
    );
  }).length;

  const totalMinutes = allActivities.reduce(
    (sum, activity) => sum + (activity.actualMinutes ?? 0),
    0,
  );

  const weakTopics = [...new Set(recommendations.map((item) => item.topic))];

  const stats = [
    {
      label: "Sessions planned",
      value: allActivities.length,
      icon: CalendarDays,
    },
    { label: "Completed", value: completed, icon: CheckCircle2 },
    { label: "Due this week", value: thisWeek, icon: Target },
    {
      label: "Time studied",
      // Sum of saved `actualMinutes`, never planned duration.
      value: formatStudyTime(totalMinutes),
      icon: Clock,
      testId: "planner-time-studied",
    },
  ];

  const allActivityData = allActivities.map((activity) => ({
    id: activity.id,
    title: activity.title,
    scheduledFor: activity.scheduledFor.toISOString(),
    durationMinutes: activity.durationMinutes,
    status: activity.status,
    courseCode: plans.find((p) => p.id === activity.planId)?.course?.code ?? null,
    reminderEnabled: activity.reminderEnabled,
    reminderAt: activity.reminderAt?.toISOString() ?? null,
    reminderNotified: activity.reminderNotified,
    reminderLastNotifiedAt:
      activity.reminderLastNotifiedAt?.toISOString() ?? null,
    actualMinutes: activity.actualMinutes,
    timerRunning: activity.timerRunning,
    startedAt: activity.startedAt?.toISOString() ?? null,
  }));

  return (
    <div className="space-y-5">
      {/* A reminder's "Start studying" arrives here as ?start=<id> and starts
          that session's existing timer. */}
      <PlannerStartAction />

      <div className="animate-rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-ink">
            Study planner
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Break revision into sessions you can actually keep, then tick them off.
          </p>
        </div>

        <PlanDialog
          courses={courses.map((course) => ({
            id: course.id,
            code: course.code,
            title: course.title,
          }))}
          weakTopics={weakTopics}
        />
        <ReminderTestButton />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="card p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-muted">
                  {stat.label}
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon size={12} />
                </span>
              </div>
              <div
                data-testid={"testId" in stat ? stat.testId : undefined}
                className="mt-2 text-[20px] leading-none font-semibold tabular-nums text-ink"
              >
                {stat.value}
              </div>
            </div>
          );
        })}
      </div>

      {allActivities.length ? (
        <StudyTimeline activities={allActivityData} />
      ) : (
        <div className="card animate-rise px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <CalendarDays size={20} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-ink">
            No study plan yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
            Tell the planner how many sessions you can manage and it will spread
            them across the weeks before your exam. If you have taken a quiz, it
            can focus the sessions on the topics you got wrong.
          </p>
          <div className="mt-5 flex justify-center">
            <PlanDialog
              courses={courses.map((course) => ({
                id: course.id,
                code: course.code,
                title: course.title,
              }))}
              weakTopics={weakTopics}
              label="Create your first plan"
            />
          </div>
        </div>
      )}

      {plans.length ? (
        <div className="space-y-4">
          {plans.map((plan) => {
            const done = plan.activities.filter(
              (activity) => activity.status === "DONE",
            ).length;
            const percent = plan.activities.length
              ? Math.round((done / plan.activities.length) * 100)
              : 0;

            return (
              <section key={plan.id} className="card animate-rise overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-[14.5px] font-semibold text-ink">
                        {plan.title}
                      </h2>
                      {plan.course ? (
                        <span className="chip border-brand-ring bg-brand-soft font-mono text-[10px] text-brand-dark">
                          {plan.course.code}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {formatDate(plan.startDate)} — {formatDate(plan.endDate)} ·{" "}
                      {done} of {plan.activities.length} sessions done
                    </p>
                    {plan.goal ? (
                      <p className="mt-1 text-[12px] text-ink-soft">
                        Goal: {plan.goal}
                      </p>
                    ) : null}
                  </div>

                  <DeletePlanButton planId={plan.id} />
                </div>

                <div className="px-4 pt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full rounded-full bg-emerald transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
