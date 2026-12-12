import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { assertSameOrigin, ApiError, errorResponse, readJson } from "@/lib/api";
import { encrypt } from "@/lib/crypto";
import {
    APPLICATION_STATUS_COOKIE,
    APPLICATION_STATUS_TTL_SECONDS,
    createApplicationStatusToken,
    SESSION_COOKIE,
} from "@/lib/session-token";
import { residentProfileSchema } from "@/lib/resident-profile-schema";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
export const runtime = "nodejs";
const schema = residentProfileSchema.extend({
    email: z.email().max(320),
    password: z.string().min(12).max(128),
    privacyAcknowledged: z.literal(true),
});
export async function POST(request) {
    try {
        assertSameOrigin(request);
        const limited = await rateLimitResponse(request, "register");
        if (limited)
            return limited;
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Please check your registration details.");
        const input = parsed.data;
        const email = input.email.trim().toLowerCase();
        const passwordHash = await bcrypt.hash(input.password, 12);
        const user = await prisma.$transaction(async (transaction) => {
            const userId = randomUUID();
            await transaction.$executeRaw `SELECT set_config('app.current_user_id', ${userId}, true)`;
            await transaction.$executeRaw `SELECT set_config('app.current_user_role', ${UserRole.RESIDENT}, true)`;
            const createdUser = await transaction.user.create({
                data: {
                    id: userId,
                    email,
                    passwordHash,
                    role: UserRole.RESIDENT,
                    isActive: false,
                    privacyNoticeAcceptedAt: new Date(),
                    privacyNoticeVersion: "2026-10-v1",
                },
                select: { id: true, email: true, role: true },
            });
            await transaction.residentProfile.create({
                data: {
                    userId: createdUser.id,
                    dateOfBirthEncrypted: encrypt(input.dateOfBirth),
                    streetAddressEncrypted: encrypt(input.street),
                    firstNameEncrypted: encrypt(input.firstName),
                    middleNameEncrypted: encrypt(input.middleName),
                    lastNameEncrypted: encrypt(input.lastName),
                    suffixEncrypted: encrypt(input.suffix),
                    purokSitioEncrypted: encrypt(input.purokSitio),
                    barangayEncrypted: encrypt(input.barangay),
                    cityMunicipalityEncrypted: encrypt(input.cityMunicipality),
                    phoneEncrypted: encrypt(input.phone),
                    civilStatusEncrypted: encrypt(input.civilStatus),
                    genderEncrypted: encrypt(input.gender),
                },
            });
            await transaction.auditLog.create({
                data: {
                    actorId: createdUser.id,
                    action: "RESIDENT_REGISTERED",
                    entity: "User",
                    entityId: createdUser.id,
                    details: { accountRole: createdUser.role },
                },
            });
            return createdUser;
        });
        const statusToken = await createApplicationStatusToken({ userId: user.id, email: user.email });
        const response = NextResponse.json({
            id: user.id,
            email: user.email,
            role: user.role,
            pendingApproval: true,
            message: "Your account is awaiting review by authorized barangay staff.",
        }, { status: 201 });
        response.cookies.set(APPLICATION_STATUS_COOKIE, statusToken, {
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
        return response;
    }
    catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return errorResponse(new ApiError(409, "An account with this email already exists."));
        }
        return errorResponse(error);
    }
}
