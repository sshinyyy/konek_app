import { UserRole } from "@prisma/client";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession, isStaff } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { withRlsContext } from "@/lib/rls";
export async function GET() {
    try {
        const session = await getSession();
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (!isStaff(session))
            throw new ApiError(403, "Staff access required.");
        const residents = await withRlsContext(session, async (tx) => {
            const accounts = await tx.user.findMany({
                where: { role: UserRole.RESIDENT, isActive: false },
                take: 100,
                orderBy: { createdAt: "asc" },
                select: {
                    id: true,
                    email: true,
                    createdAt: true,
                    profile: { select: { fullNameEncrypted: true, addressEncrypted: true, sitio: true } },
                },
            });
            return accounts.map((account) => ({
                id: account.id,
                email: account.email,
                fullName: account.profile ? decrypt(account.profile.fullNameEncrypted) : "",
                localAddress: account.profile ? decrypt(account.profile.addressEncrypted) : "",
                sitio: account.profile?.sitio ?? "",
                createdAt: account.createdAt,
            }));
        });
        return Response.json({ residents }, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
