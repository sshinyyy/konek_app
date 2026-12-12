import { UserRole } from "@prisma/client";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession, isStaff } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { getResidentAddress } from "@/lib/resident-address";
import { getResidentFullName } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
export async function GET() {
    try {
        const session = await getSession();
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (!isStaff(session))
            throw new ApiError(403, "Staff access required.");
        const { residents, pendingCount } = await withRlsContext(session, async (tx) => {
            const where = { role: UserRole.RESIDENT, isActive: false, isRejected: false };
            const [accounts, pendingCount] = await Promise.all([
                tx.user.findMany({
                    where,
                    take: 100,
                    orderBy: { createdAt: "asc" },
                    select: {
                        id: true,
                        email: true,
                        createdAt: true,
                        profile: { select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, suffixEncrypted: true, streetAddressEncrypted: true, purokSitioEncrypted: true } },
                        applicationProofs: {
                            orderBy: { createdAt: "desc" },
                            select: { id: true, fileName: true, status: true, createdAt: true },
                        },
                    },
                }),
                tx.user.count({ where }),
            ]);
            return {
                pendingCount,
                residents: accounts.map((account) => ({
                    id: account.id,
                    email: account.email,
                    fullName: account.profile ? getResidentFullName(account.profile) : "",
                    localAddress: account.profile ? getResidentAddress(account.profile) : "",
                    sitio: account.profile?.purokSitioEncrypted ? decrypt(account.profile.purokSitioEncrypted) : "",
                    proofs: account.applicationProofs,
                    createdAt: account.createdAt,
                })),
            };
        });
        return Response.json({ residents, pendingCount }, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
