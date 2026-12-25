import { redirect } from "next/navigation";

import { AccessGate } from "@/components/layout/AccessGate";
import { InviteWeekClaimer } from "@/components/layout/InviteWeekClaimer";
import { LoadErrorBanner } from "@/components/layout/LoadErrorBanner";
import { ReferralRedeemer } from "@/components/layout/ReferralRedeemer";
import { Sidebar } from "@/components/layout/Sidebar";
import { SyncErrorToast } from "@/components/layout/SyncErrorToast";
import { Topbar } from "@/components/layout/Topbar";
import { TryWorkoutSaver } from "@/components/layout/TryWorkoutSaver";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { TrackerProvider } from "@/context/TrackerContext";
import { nextFreeWorkoutAt } from "@/lib/access";
import { hasPaidAccess, readBillingConfig, type BillingStatus } from "@/lib/billing";
import { greetingFor } from "@/lib/greeting";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const billingEnabled = readBillingConfig(process.env) !== null;
  const [{ data: profile }, membership, billing, finished] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
    billingEnabled
      ? supabase.from("team_members").select("team_id").eq("user_id", user.id).limit(1)
      : Promise.resolve(null),
    billingEnabled
      ? supabase.from("athlete_billing").select("status").eq("user_id", user.id).maybeSingle()
      : Promise.resolve(null),
    // The free tier is one workout a week: when did they last finish one?
    billingEnabled
      ? supabase
          .from("workout_sessions")
          .select("ended_at")
          .eq("user_id", user.id)
          .not("ended_at", "is", null)
          .order("ended_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve(null)
  ]);

  // P-09: solo athletes without a plan get one workout a week. See nextFreeWorkoutAt for who's exempt.
  const status = (billing?.data?.status as BillingStatus | undefined) ?? null;
  const nextFreeAt = nextFreeWorkoutAt({
    billingEnabled,
    onTeam: (membership?.data?.length ?? 0) > 0,
    status,
    lastFinishedAt: (finished?.data?.ended_at as string | undefined) ?? null,
    loadFailed: Boolean(membership?.error || billing?.error || finished?.error)
  });

  return (
    <TrackerProvider userId={user.id}>
      <div className="app-shell">
        <Sidebar />

        <main id="main-content" tabIndex={-1} className="main">
          <Topbar userEmail={user.email ?? "Athlete"} displayName={profile?.display_name} greeting={greetingFor(user.created_at)} />
          <LoadErrorBanner />
          <ReferralRedeemer />
          <TryWorkoutSaver />
          {hasPaidAccess(status) && <InviteWeekClaimer userId={user.id} />}
          <AccessGate nextFreeAt={nextFreeAt} status={status}>
            {children}
          </AccessGate>
        </main>
      </div>

      <SyncErrorToast />
      <InstallPrompt />
    </TrackerProvider>
  );
}
