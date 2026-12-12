import { UserRole } from "@prisma/client";
import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt, encrypt } from "@/lib/crypto";
import { staffProfileSchema } from "@/lib/staff-profile-schema";
import { withRlsContext } from "@/lib/rls";
export async function GET() {
    try {
        const session = await getSession();
        if (!session || (session.role !== UserRole.STAFF && session.role !== UserRole.ADMIN)) {
            throw new ApiError(403, "Staff access required.");
        }
        const profile = await withRlsContext(session, (tx) => tx.staffProfile.findUnique({ where: { userId: session.userId } }));
        return Response.json({
            firstName: profile?.firstNameEncrypted ? decrypt(profile.firstNameEncrypted) : "",
            middleName: profile?.middleNameEncrypted ? decrypt(profile.middleNameEncrypted) : "",
            lastName: profile?.lastNameEncrypted ? decrypt(profile.lastNameEncrypted) : "",
            jobTitle: profile?.jobTitle ?? "",
            phone: profile ? decrypt(profile.phoneEncrypted) : "",
        });
    }
    catch (error) {
        return errorResponse(error);
    }
}
export async function PATCH(request) {
    try {
        assertSameOrigin(request);
        const session = await getSession();
        if (!session || (session.role !== UserRole.STAFF && session.role !== UserRole.ADMIN)) {
            throw new ApiError(403, "Staff access required.");
        }
        const parsed = staffProfileSchema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Check the first, middle, and last name, job title, and contact number.");
        const profile = parsed.data;
        await withRlsContext(session, async (tx) => {
            const current = await tx.staffProfile.findUnique({ where: { userId: session.userId } });
            const changedFields = [
                ...(!current || decrypt(current.firstNameEncrypted) !== profile.firstName ? ["firstName"] : []),
                ...(!current || (current.middleNameEncrypted ? decrypt(current.middleNameEncrypted) : "") !== profile.middleName ? ["middleName"] : []),
                ...(!current || (current.lastNameEncrypted ? decrypt(current.lastNameEncrypted) : "") !== profile.lastName ? ["lastName"] : []),
                ...(!current || current.jobTitle !== profile.jobTitle ? ["jobTitle"] : []),
                ...(!current || decrypt(current.phoneEncrypted) !== profile.phone ? ["phone"] : []),
            ];
            await tx.staffProfile.upsert({
                where: { userId: session.userId },
                create: {
                    userId: session.userId,
                    firstNameEncrypted: encrypt(profile.firstName),
                    middleNameEncrypted: encrypt(profile.middleName),
                    lastNameEncrypted: encrypt(profile.lastName),
                    jobTitle: profile.jobTitle,
                    phoneEncrypted: encrypt(profile.phone),
                },
                update: {
                    firstNameEncrypted: encrypt(profile.firstName),
                    middleNameEncrypted: encrypt(profile.middleName),
                    lastNameEncrypted: encrypt(profile.lastName),
                    jobTitle: profile.jobTitle,
                    phoneEncrypted: encrypt(profile.phone),
                },
            });
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "STAFF_PROFILE_UPDATED",
                    entity: "StaffProfile",
                    entityId: session.userId,
                    details: { changedFields },
                },
            });
        });
        return Response.json({ ok: true });
    }
    catch (error) {
        return errorResponse(error);
    }
}
