import { UserRole } from "@prisma/client";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";
export async function GET() {
    try {
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const summary = await withRlsContext(session, async (tx) => {
            const [accountCount, profileChangeCount] = await Promise.all([
                tx.user.count(),
                tx.auditLog.count({
                    where: { action: "RESIDENT_PROFILE_UPDATED", entity: "ResidentProfile" },
                }),
            ]);
            return { accountCount, profileChangeCount };
        });
        return Response.json(summary, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
