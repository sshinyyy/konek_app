import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { assertSameOrigin, ApiError, errorResponse, readJson } from "@/lib/api";
import { encrypt } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import { formatResidentAddress, formatResidentName, residentIdentityAddressSchema } from "@/lib/resident-profile-schema";
export const runtime = "nodejs";
const schema = residentIdentityAddressSchema.extend({
    email: z.email().max(320),
    password: z.string().min(12).max(128),
    dateOfBirth: z.iso.date(),
    phone: z.string().trim().regex(/^\d{11}$/),
    civilStatus: z.enum(["Single", "Married", "Widowed", "Separated"]),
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
                    fullNameEncrypted: encrypt(formatResidentName(input)),
                    dateOfBirthEncrypted: encrypt(input.dateOfBirth),
                    addressEncrypted: encrypt(formatResidentAddress(input)),
                    streetAddressEncrypted: encrypt(input.street),
                    sitio: input.purokSitio,
                    firstNameEncrypted: encrypt(input.firstName),
                    middleNameEncrypted: encrypt(input.middleName),
                    lastNameEncrypted: encrypt(input.lastName),
                    suffixEncrypted: encrypt(input.suffix),
                    houseNumberEncrypted: encrypt(input.houseNumber),
                    streetEncrypted: encrypt(input.street),
                    purokSitioEncrypted: encrypt(input.purokSitio),
                    barangayEncrypted: encrypt(input.barangay),
                    cityMunicipalityEncrypted: encrypt(input.cityMunicipality),
                    provinceEncrypted: encrypt(input.province),
                    postalCodeEncrypted: encrypt(input.postalCode),
                    phoneEncrypted: encrypt(input.phone),
                    civilStatusEncrypted: encrypt(input.civilStatus),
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
        return NextResponse.json({
            id: user.id,
            email: user.email,
            role: user.role,
            pendingApproval: true,
            message: "Your account is awaiting review by authorized barangay staff.",
        }, { status: 201 });
    }
    catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return errorResponse(new ApiError(409, "An account with this email already exists."));
        }
        return errorResponse(error);
    }
}
