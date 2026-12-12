import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { assertSameOrigin, ApiError, errorResponse, readJson } from "@/lib/api";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth";
import {
    APPLICATION_STATUS_COOKIE,
    APPLICATION_STATUS_TTL_SECONDS,
    createApplicationStatusToken,
} from "@/lib/session-token";
import { logPerformance } from "@/lib/performance";
import { withRlsContext } from "@/lib/rls";
import { rateLimitResponse } from "@/lib/rate-limit";
const schema = z.object({ email: z.email().max(320), password: z.string().min(1).max(128) });
export async function POST(request) {
    const startedAt = performance.now();
    try {
        assertSameOrigin(request);
        const limited = await rateLimitResponse(request, "login");
        if (limited)
            return limited;
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Enter a valid email and password.");
        const email = parsed.data.email.trim().toLowerCase();
        const user = await withRlsContext({ userId: "00000000-0000-0000-0000-000000000000", email, role: UserRole.RESIDENT }, async (transaction) => {
            await transaction.$executeRaw `SELECT set_config('app.login_email', ${email}, true)`;
            return transaction.user.findUnique({ where: { email } });
        });
        if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
            throw new ApiError(401, "Email or password is incorrect.");
        }
        const session = { userId: user.id, email: user.email, role: user.role };
        if (!user.isActive && user.role === UserRole.RESIDENT) {
            const token = await createApplicationStatusToken(session);
            const response = NextResponse.json({
                id: user.id,
                email: user.email,
                role: user.role,
                applicationStatusOnly: true,
            });
            response.cookies.set(APPLICATION_STATUS_COOKIE, token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict",
                path: "/",
                maxAge: APPLICATION_STATUS_TTL_SECONDS,
            });
            response.cookies.set(SESSION_COOKIE, "", {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict",
                path: "/",
                maxAge: 0,
            });
            await withRlsContext(session, (tx) => tx.auditLog.create({
                data: {
                    actorId: user.id,
                    action: "RESIDENT_APPLICATION_STATUS_LOGIN",
                    entity: "User",
                    entityId: user.id,
                    details: { accountStatus: user.isRejected ? "DECLINED" : "PENDING" },
                },
            }));
            return response;
        }
        if (!user.isActive) {
            throw new ApiError(401, "Email or password is incorrect.");
        }
        const [token] = await Promise.all([
            createSessionToken(session),
            withRlsContext(session, (tx) => tx.auditLog.create({
                data: {
                    actorId: user.id,
                    action: "USER_LOGIN",
                    entity: "User",
                    entityId: user.id,
                    details: { accountRole: user.role },
                },
            })),
        ]);
        const response = NextResponse.json({ id: user.id, email: user.email, role: user.role });
        response.cookies.set(SESSION_COOKIE, token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            path: "/",
            maxAge: SESSION_TTL_SECONDS,
        });
        response.cookies.set(APPLICATION_STATUS_COOKIE, "", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            path: "/",
            maxAge: 0,
        });
        return response;
    }
    catch (error) {
        return errorResponse(error);
    }
    finally {
        logPerformance("auth.login", startedAt);
    }
}
