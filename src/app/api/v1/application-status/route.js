import { ApiError, errorResponse } from "@/lib/api";
import { getResidentApplicationAccess, getResidentApplicationStatus } from "@/lib/resident-application";
import { withRlsContext } from "@/lib/rls";

export async function GET() {
    try {
        const access = await getResidentApplicationAccess();
        if (!access) {
            throw new ApiError(401, "Sign in to view your application status.");
        }
        const proofs = await withRlsContext(access.session, (tx) => tx.residentApplicationProof.findMany({
            where: { userId: access.account.id },
            orderBy: { createdAt: "desc" },
            select: { id: true, fileName: true, status: true, createdAt: true },
        }));
        return Response.json({
            status: getResidentApplicationStatus(access.account),
            reviewMessage: access.account.reviewMessage,
            createdAt: access.account.createdAt,
            proofs,
        }, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
