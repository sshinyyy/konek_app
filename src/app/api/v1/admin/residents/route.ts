import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { withRlsContext } from "@/lib/rls";

const pageSize = 50;

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (session?.role !== UserRole.ADMIN) throw new ApiError(403, "System administrator access required.");

    const params = new URL(request.url).searchParams;
    const search = (params.get("q") ?? "").trim();
    if (search.length > 120) throw new ApiError(400, "Search terms must be 120 characters or fewer.");
    const cursorValue = params.get("cursor");
    const cursor = cursorValue ? z.uuid().safeParse(cursorValue) : null;
    if (cursor && !cursor.success) throw new ApiError(400, "The resident page cursor is invalid.");

    const result = await withRlsContext(session, async (tx) => {
      const residents = await tx.user.findMany({
        where: {
          role: UserRole.RESIDENT,
          ...(search ? { email: { contains: search, mode: "insensitive" as const } } : {}),
        },
        take: pageSize + 1,
        ...(cursor?.success ? { cursor: { id: cursor.data }, skip: 1 } : {}),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          email: true,
          isActive: true,
          createdAt: true,
          profile: { select: { fullNameEncrypted: true, barangayEncrypted: true } },
        },
      });
      const hasMore = residents.length > pageSize;
      const page = residents.slice(0, pageSize);
      return {
        residents: page.map((resident) => ({
          id: resident.id,
          email: resident.email,
          isActive: resident.isActive,
          createdAt: resident.createdAt,
          fullName: resident.profile ? decrypt(resident.profile.fullNameEncrypted) : "",
          barangay: resident.profile?.barangayEncrypted ? decrypt(resident.profile.barangayEncrypted) : "",
        })),
        nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
      };
    });
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
