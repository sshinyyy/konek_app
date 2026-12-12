import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ResidentDashboard } from "@/components/resident-dashboard";
import { getSession } from "@/lib/auth";
import { getRequestPage } from "@/lib/request-query";
import { getResidentFullName } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
export default async function HomePage() {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role === UserRole.ADMIN)
        redirect("/admin");
    if (session.role === UserRole.STAFF)
        redirect("/staff");
    const [profile, initialPage] = await Promise.all([
        withRlsContext(session, (tx) => tx.residentProfile.findUnique({
            where: { userId: session.userId },
            select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, suffixEncrypted: true },
        })),
        getRequestPage(session, 0),
    ]);
    const name = profile ? getResidentFullName(profile) : "Resident";
    const today = new Date().toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
    }).toUpperCase();
    return <AppShell role={session.role} email={session.email} fullName={name}><ResidentDashboard key="overview" fullName={name} today={today} initialPage={initialPage}/></AppShell>;
}
