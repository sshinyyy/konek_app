import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";
import { APPLICATION_STATUS_COOKIE, verifyApplicationStatusToken } from "@/lib/session-token";

export async function getResidentApplicationAccess() {
    const token = (await cookies()).get(APPLICATION_STATUS_COOKIE)?.value;
    let session = token ? await verifyApplicationStatusToken(token) : null;
    if (!session) {
        session = await getSession();
    }
    if (!session || session.role !== "RESIDENT") {
        return null;
    }
    const account = await withRlsContext(session, (tx) => tx.user.findUnique({
        where: { id: session.userId },
        select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            isRejected: true,
            reviewMessage: true,
            createdAt: true,
        },
    }));
    if (!account || account.role !== "RESIDENT") {
        return null;
    }
    return { session, account };
}

export function getResidentApplicationStatus(account) {
    if (account.isActive) {
        return "APPROVED";
    }
    return account.isRejected ? "DECLINED" : "PENDING";
}
