import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse } from "@/lib/api";
import { getSession, isStaff } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";
export async function PATCH(request, context) {
    try {
        assertSameOrigin(request);
        const session = await getSession();
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (!isStaff(session))
            throw new ApiError(403, "Staff access required.");
        const { id } = await context.params;
        if (!z.uuid().safeParse(id).success)
            throw new ApiError(400, "The resident ID is invalid.");
        await withRlsContext(session, async (tx) => {
            const account = await tx.user.findFirst({
                where: { id, role: UserRole.RESIDENT },
                select: { isActive: true, isRejected: true },
            });
            if (!account)
                throw new ApiError(404, "Resident account not found.");
            if (account.isActive)
                throw new ApiError(409, "This resident account is already active.");
            if (account.isRejected)
                throw new ApiError(409, "This resident account has already been declined.");
            const activated = await tx.user.updateMany({
                where: { id, role: UserRole.RESIDENT, isActive: false, isRejected: false },
                data: { isActive: true, reviewMessage: null },
            });
            if (activated.count !== 1)
                throw new ApiError(409, "This resident account has already been reviewed.");
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "RESIDENT_ACCOUNT_APPROVED",
                    entity: "User",
                    entityId: id,
                    details: { previousStatus: "PENDING_APPROVAL", newStatus: "ACTIVE" },
                },
            });
        });
        return Response.json({ ok: true });
    }
    catch (error) {
        return errorResponse(error);
    }
}
