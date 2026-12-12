import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin-console";
import { AppShell } from "@/components/app-shell";
import { StaffDashboard } from "@/components/staff-dashboard";
import { decrypt } from "@/lib/crypto";
import { getStaffProfileName } from "@/lib/staff-profile-schema";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";
export async function AdminPage({ section, }) {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role !== UserRole.ADMIN)
        redirect("/");
    const profile = await withRlsContext(session, (tx) => tx.staffProfile.findUnique({
        where: { userId: session.userId },
        select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, jobTitle: true, phoneEncrypted: true },
    }));
    const initialProfile = profile
        ? {
            firstName: profile.firstNameEncrypted ? decrypt(profile.firstNameEncrypted) : "",
            middleName: profile.middleNameEncrypted ? decrypt(profile.middleNameEncrypted) : "",
            lastName: profile.lastNameEncrypted ? decrypt(profile.lastNameEncrypted) : "",
            jobTitle: profile.jobTitle,
            phone: decrypt(profile.phoneEncrypted),
        }
        : { firstName: "", middleName: "", lastName: "", jobTitle: "Administrator", phone: "" };
    const fullName = getStaffProfileName(profile) || session.email;
    return (<AppShell role={session.role} email={session.email} fullName={fullName}>
      {section === "profile"
            ? <StaffDashboard initialProfile={initialProfile} section="profile" isAdministrator/>
            : <AdminConsole key={section} section={section}/>}
    </AppShell>);
}
