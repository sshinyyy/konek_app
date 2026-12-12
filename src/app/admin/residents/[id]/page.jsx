import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminResidentDetail } from "@/components/admin-resident-detail";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";
import { getAdministratorDisplayName } from "@/lib/admin-display-name";
export default async function AdministrationResidentProfilePage({ params, }) {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role !== UserRole.ADMIN)
        redirect("/");
    const { id } = await params;
    const fullName = await getAdministratorDisplayName(session);
    return (<AppShell role={session.role} fullName={fullName}>
      <AdminResidentDetail residentId={id}/>
    </AppShell>);
}
