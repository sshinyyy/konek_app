import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ResidentDashboard } from "@/components/resident-dashboard";
import { getSession } from "@/lib/auth";
import { getRequestPage } from "@/lib/request-query";
import { getResidentFullName } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
export default async function RequestsPage() {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role !== UserRole.RESIDENT)
        redirect(session.role === UserRole.ADMIN ? "/admin" : "/staff");
    const [profile, initialPage] = await Promise.all([
        withRlsContext(session, (tx) => tx.residentProfile.findUnique({
            where: { userId: session.userId },
            select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, suffixEncrypted: true },
        })),
        getRequestPage(session, 0),
    ]);
    const fullName = profile ? getResidentFullName(profile) : "Resident";
    const today = new Date().toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
    }).toUpperCase();
    return (<AppShell role={session.role} email={session.email} fullName={fullName}>
      <ResidentDashboard key="requests" fullName={fullName} today={today} section="requests" initialPage={initialPage}/>
    </AppShell>);
}
