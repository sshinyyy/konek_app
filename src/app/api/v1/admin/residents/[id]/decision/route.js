import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";

const schema = z.object({
    action: z.literal("decline"),
    reason: z.string().trim().min(1).max(1000),
});

export async function PATCH(request, context) {
    try {
        assertSameOrigin(request);
        const session = await getSession();
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (session.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const { id } = await context.params;
        if (!z.uuid().safeParse(id).success)
            throw new ApiError(400, "The resident ID is invalid.");
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Provide a reason for declining this resident account.");

        await withRlsContext(session, async (tx) => {
            const account = await tx.user.findFirst({
                where: { id, role: UserRole.RESIDENT },
                select: { isActive: true, isRejected: true },
            });
            if (!account)
                throw new ApiError(404, "Resident account not found.");
            if (account.isActive)
                throw new ApiError(409, "An active resident account cannot be declined.");
            if (account.isRejected)
                throw new ApiError(409, "This resident account has already been declined.");

            const declined = await tx.user.updateMany({
                where: { id, role: UserRole.RESIDENT, isActive: false, isRejected: false },
                data: { isRejected: true, reviewMessage: parsed.data.reason },
            });
            if (declined.count !== 1)
                throw new ApiError(409, "This resident account has already been reviewed.");

            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "RESIDENT_ACCOUNT_DECLINED",
                    entity: "User",
                    entityId: id,
                    details: {
                        previousStatus: "PENDING_APPROVAL",
                        newStatus: "DECLINED",
                        reason: parsed.data.reason,
                    },
                },
            });
        });
        return Response.json({ ok: true });
    }
    catch (error) {
        return errorResponse(error);
    }
}
