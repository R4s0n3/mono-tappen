import { DashNavigation } from "@/app/_components/dash-navigation";
import { env } from "@/env";
import { getServerAuthSession } from "@/server/auth";
import { isAdminEmail } from "@/server/moderation/admin";

import { ReportQueue } from "./report-queue";

export default async function ReportsPage() {
  const session = await getServerAuthSession();
  const allowed = isAdminEmail(session?.user?.email, env.ADMIN_EMAILS);

  return (
    <main className="relative flex min-h-screen w-full flex-col bg-gradient-to-b from-tappen-blue-500 to-tappen-blue-800 text-tappen-blue-50">
      {session ? <DashNavigation page="profile" session /> : null}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-16 pt-40">
        <h1 className="font-bang text-4xl">Reports</h1>
        <p className="text-tappen-blue-200">
          Cards with 3 open reports are hidden from Discover until you dismiss or remove them. Remove objectionable content within 24 hours.
        </p>
        {!session ? <p>Sign in to review reports.</p> : null}
        {session && !allowed ? <p>This page is for moderators.</p> : null}
        {allowed ? <ReportQueue /> : null}
      </div>
    </main>
  );
}
