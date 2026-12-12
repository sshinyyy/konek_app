import { VerificationPortal } from "@/components/verification-portal";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";
import { getStaffProfileName } from "@/lib/staff-profile-schema";
import { getResidentFullName } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
import { UserRole } from "@prisma/client";
export const metadata = {
    title: "Verify a document · Konek Barangay",
    description: "Check an official barangay document against the issuance registry.",
    robots: { index: false, follow: false },
};
export default async function VerifyPage({ searchParams, }) {
    const params = await searchParams;
    const session = await getSession();
    if (!session)
        return <VerificationPortal initialToken={params.token ?? ""}/>;
    const profile = await withRlsContext(session, (tx) => session.role === UserRole.RESIDENT
        ? tx.residentProfile.findUnique({ where: { userId: session.userId }, select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, suffixEncrypted: true } })
        : tx.staffProfile.findUnique({ where: { userId: session.userId }, select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true } }));
    const fullName = session.role === UserRole.RESIDENT
        ? profile ? getResidentFullName(profile) : "Resident"
        : getStaffProfileName(profile) || (session.role === UserRole.ADMIN ? "Administrator" : "Staff member");
    return (<AppShell role={session.role} fullName={fullName}>
      <VerificationPortal initialToken={params.token ?? ""} embedded/>
    </AppShell>);
}
