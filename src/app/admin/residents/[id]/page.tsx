import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminResidentDetail } from "@/components/admin-resident-detail";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";

export default async function AdministrationResidentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== UserRole.ADMIN) redirect("/");
  const { id } = await params;

  return (
    <AppShell role={session.role} email={session.email} fullName={session.email}>
      <AdminResidentDetail residentId={id} />
    </AppShell>
  );
}
