import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";
const schema = z.object({ isActive: z.boolean() });
export async function PATCH(request, context) {
    try {
        assertSameOrigin(request);
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Provide an active status.");
        const { id } = await context.params;
        await withRlsContext(session, async (tx) => {
            const current = await tx.user.findFirst({
                where: { id, role: UserRole.STAFF },
                select: { isActive: true },
            });
            if (!current)
                throw new ApiError(404, "Staff account not found.");
            const result = await tx.user.updateMany({
                where: { id, role: UserRole.STAFF },
                data: { isActive: parsed.data.isActive },
            });
            if (result.count !== 1)
                throw new ApiError(404, "Staff account not found.");
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: parsed.data.isActive ? "STAFF_ACCOUNT_ENABLED" : "STAFF_ACCOUNT_DISABLED",
                    entity: "User",
                    entityId: id,
                    details: {
                        previousStatus: current.isActive ? "ACTIVE" : "DISABLED",
                        newStatus: parsed.data.isActive ? "ACTIVE" : "DISABLED",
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
