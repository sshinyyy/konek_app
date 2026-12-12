import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { getResidentAddress, getResidentStreet } from "@/lib/resident-address";
import { getResidentFullName, getResidentNameParts } from "@/lib/resident-name";
import { withRlsContext } from "@/lib/rls";
export async function GET(_request, context) {
    try {
        const session = await getSession();
        if (session?.role !== UserRole.ADMIN)
            throw new ApiError(403, "System administrator access required.");
        const { id } = await context.params;
        if (!z.uuid().safeParse(id).success)
            throw new ApiError(400, "The resident ID is invalid.");
        const resident = await withRlsContext(session, async (tx) => {
            const profile = await tx.residentProfile.findUnique({
                where: { userId: id },
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            role: true,
                            isActive: true,
                            isRejected: true,
                            reviewMessage: true,
                            createdAt: true,
                            updatedAt: true,
                            applicationProofs: {
                                orderBy: { createdAt: "desc" },
                                select: { id: true, fileName: true, status: true, createdAt: true },
                            },
                        },
                    },
                },
            });
            if (!profile || profile.user.role !== UserRole.RESIDENT) {
                throw new ApiError(404, "Resident profile not found.");
            }
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "RESIDENT_PROFILE_VIEWED",
                    entity: "ResidentProfile",
                    entityId: profile.id,
                    details: { sectionsViewed: ["account", "residentProfile", "contact", "address"] },
                },
            });
            const nameParts = getResidentNameParts(profile);
            const fullName = getResidentFullName(profile);
            return {
                account: {
                    id: profile.user.id,
                    email: profile.user.email,
                    isActive: profile.user.isActive,
                    isRejected: profile.user.isRejected,
                    reviewMessage: profile.user.reviewMessage,
                    createdAt: profile.user.createdAt,
                    updatedAt: profile.user.updatedAt,
                },
                proofs: profile.user.applicationProofs,
                profile: {
                    fullName,
                    firstName: nameParts.firstName,
                    middleName: nameParts.middleName,
                    lastName: nameParts.lastName,
                    suffix: nameParts.suffix,
                    dateOfBirth: decrypt(profile.dateOfBirthEncrypted),
                    address: getResidentAddress(profile),
                    street: getResidentStreet(profile),
                    purokSitio: profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted) : "",
                    barangay: profile.barangayEncrypted ? decrypt(profile.barangayEncrypted) : "",
                    cityMunicipality: profile.cityMunicipalityEncrypted ? decrypt(profile.cityMunicipalityEncrypted) : "",
                    phone: decrypt(profile.phoneEncrypted),
                    civilStatus: decrypt(profile.civilStatusEncrypted),
                    gender: profile.genderEncrypted ? decrypt(profile.genderEncrypted) : "",
                    createdAt: profile.createdAt,
                    updatedAt: profile.updatedAt,
                },
            };
        });
        return Response.json(resident, { headers: { "Cache-Control": "private, no-store" } });
    }
    catch (error) {
        return errorResponse(error);
    }
}
