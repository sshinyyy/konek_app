import { Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { withRlsContext } from "@/lib/rls";

const ADMIN_ACCOUNT_LIMIT = 5;
const ADMIN_CREATION_LOCK_KEY = 731205840129n;
const schema = z.object({
    email: z.string().trim().pipe(z.email().max(320)),
    password: z.string().min(12).max(128).regex(/[A-Za-z]/).regex(/[0-9]/),
});

export async function GET() {
    try {
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");

        const result = await withRlsContext(session, async (tx) => {
            const where = { role: UserRole.ADMIN };
            const administrators = await tx.user.findMany({
                where,
                select: { id: true, email: true, isActive: true, createdAt: true },
                orderBy: { createdAt: "asc" },
            });
            return { administrators, count: administrators.length, limit: ADMIN_ACCOUNT_LIMIT };
        });
        return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}

export async function POST(request) {
    try {
        assertSameOrigin(request);
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Enter a valid email and a 12-character password containing a letter and a number.");

        const email = parsed.data.email.trim().toLowerCase();
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        const administrator = await withRlsContext(session, async (tx) => {
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(${ADMIN_CREATION_LOCK_KEY}) IS NULL AS "locked"`;
            const count = await tx.user.count({ where: { role: UserRole.ADMIN } });
            if (count >= ADMIN_ACCOUNT_LIMIT)
                throw new ApiError(409, "The five-account administrator limit has been reached. Disabled accounts still count toward the limit.");

            const created = await tx.user.create({
                data: { email, passwordHash, role: UserRole.ADMIN },
                select: { id: true, email: true, isActive: true, createdAt: true },
            });
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "ADMIN_ACCOUNT_CREATED",
                    entity: "User",
                    entityId: created.id,
                    details: { accountRole: UserRole.ADMIN },
                },
            });
            return created;
        });
        return Response.json(administrator, { status: 201 });
    }
    catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return errorResponse(new ApiError(409, "An account with this email already exists."));
        }
        return errorResponse(error);
    }
}
