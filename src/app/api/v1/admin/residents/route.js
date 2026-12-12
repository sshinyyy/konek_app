import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { getResidentFullName } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
const pageSize = 50;
export async function GET(request) {
    try {
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const params = new URL(request.url).searchParams;
        const sitio = (params.get("sitio") ?? "").trim();
        if (sitio.length > 100)
            throw new ApiError(400, "Sitio filters must be 100 characters or fewer.");
        const status = params.get("status") ?? "all";
        if (!["all", "active", "pending", "rejected"].includes(status)) {
            throw new ApiError(400, "Choose a valid resident account status.");
        }
        const cursorValue = params.get("cursor");
        const cursor = cursorValue ? z.uuid().safeParse(cursorValue) : null;
        if (cursor && !cursor.success)
            throw new ApiError(400, "The resident page cursor is invalid.");
        const result = await withRlsContext(session, async (tx) => {
            const where = {
                role: UserRole.RESIDENT,
                ...(status === "pending" ? { isActive: false, isRejected: false } : {}),
                ...(status === "active" ? { isActive: true } : {}),
                ...(status === "rejected" ? { isRejected: true } : {}),
            };
            const batchSize = sitio ? 100 : pageSize + 1;
            const residents = [];
            let scanCursor = cursor?.success ? cursor.data : undefined;
            let scanComplete = false;
            while (residents.length <= pageSize && !scanComplete) {
                const batch = await tx.user.findMany({
                    where,
                    take: batchSize,
                    ...(scanCursor ? { cursor: { id: scanCursor }, skip: 1 } : {}),
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                    select: {
                        id: true,
                        email: true,
                        isActive: true,
                        isRejected: true,
                        createdAt: true,
                        profile: { select: { firstNameEncrypted: true, middleNameEncrypted: true, lastNameEncrypted: true, suffixEncrypted: true, purokSitioEncrypted: true } },
                    },
                });
                if (!batch.length) {
                    scanComplete = true;
                    break;
                }
                for (const resident of batch) {
                    const residentSitio = resident.profile?.purokSitioEncrypted
                        ? decrypt(resident.profile.purokSitioEncrypted)
                        : "";
                    if (!sitio || residentSitio.toLocaleLowerCase().includes(sitio.toLocaleLowerCase())) {
                        residents.push({ ...resident, residentSitio });
                    }
                }
                scanCursor = batch[batch.length - 1].id;
                scanComplete = batch.length < batchSize;
                if (!sitio) {
                    break;
                }
            }
            const hasMore = residents.length > pageSize;
            const page = residents.slice(0, pageSize);
            return {
                residents: page.map((resident) => ({
                    id: resident.id,
                    email: resident.email,
                    isActive: resident.isActive,
                    isRejected: resident.isRejected,
                    createdAt: resident.createdAt,
                    fullName: resident.profile ? getResidentFullName(resident.profile) : "",
                    sitio: resident.residentSitio,
                })),
                nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
            };
        });
        return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
