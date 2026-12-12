import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { StaffDashboard } from "@/components/staff-dashboard";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { getRequestPage } from "@/lib/request-query";
import { getStaffProfileName } from "@/lib/staff-profile-schema";
import { withRlsContext } from "@/lib/rls";
export async function StaffPage({ section, }) {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role !== UserRole.STAFF && session.role !== UserRole.ADMIN)
        redirect("/");
    const [profile, initialPage] = await Promise.all([
        withRlsContext(session, (tx) => tx.staffProfile.findUnique({
            where: { userId: session.userId },
            select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, jobTitle: true, phoneEncrypted: true },
        })),
        section === "dashboard" ? getRequestPage(session, 0) : Promise.resolve(undefined),
    ]);
    const staffProfile = profile
        ? {
            firstName: profile.firstNameEncrypted ? decrypt(profile.firstNameEncrypted) : "",
            middleName: profile.middleNameEncrypted ? decrypt(profile.middleNameEncrypted) : "",
            lastName: profile.lastNameEncrypted ? decrypt(profile.lastNameEncrypted) : "",
            jobTitle: profile.jobTitle,
            phone: decrypt(profile.phoneEncrypted),
        }
        : { firstName: "", middleName: "", lastName: "", jobTitle: "", phone: "" };
    const name = getStaffProfileName(profile) || (session.role === UserRole.ADMIN ? "Administrator" : "Staff member");
    const isAdministrator = session.role === UserRole.ADMIN;
    return (<AppShell role={session.role} fullName={name}>
      <StaffDashboard key={section} initialProfile={staffProfile} section={section} initialPage={initialPage} isAdministrator={isAdministrator}/>
    </AppShell>);
}
