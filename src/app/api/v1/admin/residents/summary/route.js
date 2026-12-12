import { UserRole } from "@prisma/client";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { withRlsContext } from "@/lib/rls";
export async function GET() {
    try {
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const summary = await withRlsContext(session, async (tx) => {
            const now = new Date();
            const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
            const monthRanges = Array.from({ length: 6 }, (_, index) => {
                const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
                const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
                return {
                    month: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`,
                    start,
                    end,
                };
            });
            const [accountCount, pendingApprovalCount, profileChangeCount, residentsBySitio, requestStatuses, requestTypes, requestTrends, certificatesIssuedThisMonth] = await Promise.all([
                tx.user.count({ where: { role: UserRole.RESIDENT } }),
                tx.user.count({ where: { role: UserRole.RESIDENT, isActive: false, isRejected: false } }),
                tx.auditLog.count({
                    where: { action: "RESIDENT_PROFILE_UPDATED", entity: "ResidentProfile" },
                }),
                tx.residentProfile.findMany({ select: { purokSitioEncrypted: true } }),
                tx.documentRequest.groupBy({
                    by: ["status"],
                    _count: { _all: true },
                }),
                tx.documentRequest.groupBy({
                    by: ["type"],
                    _count: { _all: true },
                }),
                Promise.all(monthRanges.map(async ({ month, start, end }) => ({
                    month,
                    count: await tx.documentRequest.count({
                        where: { submittedAt: { gte: start, lt: end } },
                    }),
                }))),
                tx.issuedDocument.count({
                    where: { issuedAt: { gte: currentMonthStart, lt: new Date(Date.UTC(currentMonthStart.getUTCFullYear(), currentMonthStart.getUTCMonth() + 1, 1)) } },
                }),
            ]);
            const residentGroups = new Map();
            for (const profile of residentsBySitio) {
                const sitio = profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted).trim() : "";
                const label = sitio || "Not specified";
                residentGroups.set(label, (residentGroups.get(label) ?? 0) + 1);
            }
            const residentsBySitioSummary = Array.from(residentGroups, ([sitio, count]) => ({ sitio, count }))
                .sort((left, right) => right.count - left.count);
            return {
                accountCount,
                pendingApprovalCount,
                profileChangeCount,
                residentsBySitio: residentsBySitioSummary,
                requestCounts: Object.fromEntries(requestStatuses.map(({ status, _count }) => [status, _count._all])),
                requestTypeCounts: Object.fromEntries(requestTypes.map(({ type, _count }) => [type, _count._all])),
                requestTrends,
                certificatesIssuedThisMonth,
            };
        });
        return Response.json(summary, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
