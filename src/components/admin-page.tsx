import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin-console";
import { AppShell } from "@/components/app-shell";
import { StaffDashboard } from "@/components/staff-dashboard";
import { decrypt } from "@/lib/crypto";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";

export async function AdminPage({
  section,
}: {
  section: "overview" | "staff" | "settings" | "activity" | "residents" | "profile";
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== UserRole.ADMIN) redirect("/");
  const profile = await withRlsContext(session, (tx) =>
    tx.staffProfile.findUnique({
      where: { userId: session.userId },
      select: { fullNameEncrypted: true, jobTitle: true, phoneEncrypted: true },
    }),
  );
  const initialProfile = profile
    ? {
        fullName: decrypt(profile.fullNameEncrypted),
        jobTitle: profile.jobTitle,
        phone: decrypt(profile.phoneEncrypted),
      }
    : { fullName: "", jobTitle: "Administrator", phone: "" };
  const fullName = initialProfile.fullName || session.email;

  return (
    <AppShell role={session.role} email={session.email} fullName={fullName}>
      {section === "profile"
        ? <StaffDashboard staffName={fullName} initialProfile={initialProfile} section="profile" isAdministrator />
        : <AdminConsole key={section} email={session.email} section={section} />}
    </AppShell>
  );
}
