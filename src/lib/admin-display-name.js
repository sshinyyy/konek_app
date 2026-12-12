import { getStaffProfileName } from "@/lib/staff-profile-schema";
import { withRlsContext } from "@/lib/rls";

export async function getAdministratorDisplayName(session) {
    const profile = await withRlsContext(session, (tx) => tx.staffProfile.findUnique({
        where: { userId: session.userId },
        select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true },
    }));
    return getStaffProfileName(profile) || "Administrator";
}
