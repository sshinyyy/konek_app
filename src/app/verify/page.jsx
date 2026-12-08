import { VerificationPortal } from "@/components/verification-portal";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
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
    const model = session.role === UserRole.RESIDENT ? "residentProfile" : "staffProfile";
    const profile = await withRlsContext(session, (tx) => tx[model].findUnique({
        where: { userId: session.userId },
        select: { fullNameEncrypted: true },
    }));
    const fullName = profile ? decrypt(profile.fullNameEncrypted) : session.email;
    return (<AppShell role={session.role} email={session.email} fullName={fullName}>
      <VerificationPortal initialToken={params.token ?? ""} embedded/>
    </AppShell>);
}
