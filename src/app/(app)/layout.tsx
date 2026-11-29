import { AppShell } from "@/components/app-shell";
import { ReminderProvider } from "@/components/reminder-provider";
import { startReminderScheduler } from "@/lib/push-scheduler";
import { requireUser } from "@/lib/auth";
import { isAiConfigured } from "@/lib/ai/gemini";

// Start the background reminder delivery scheduler (Web Push for closed tabs).
// Safe to call multiple times; runs once per server process.
void startReminderScheduler();

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return (
    <AppShell
      user={{
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        programmeName: user.programme?.code ?? null,
        yearOfStudy: user.yearOfStudy,
      }}
      aiConfigured={isAiConfigured()}
    >
      {children}
      {/* One reminder poll + one auto-refresh loop for the whole app. */}
      <ReminderProvider role={user.role} />
    </AppShell>
  );
}
