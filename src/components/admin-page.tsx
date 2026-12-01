import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin-console";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";

export async function AdminPage({
  section,
}: {
  section: "overview" | "staff" | "settings" | "activity" | "residents";
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== UserRole.ADMIN) redirect("/");

  return (
    <AppShell role={session.role} email={session.email} fullName={session.email}>
      <AdminConsole key={section} email={session.email} section={section} />
    </AppShell>
  );
}
