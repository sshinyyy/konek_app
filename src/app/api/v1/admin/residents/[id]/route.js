import { UserRole } from "@prisma/client";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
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
                        select: { id: true, email: true, role: true, isActive: true, createdAt: true, updatedAt: true },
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
            const fullName = decrypt(profile.fullNameEncrypted);
            const nameParts = fullName.trim().split(/\s+/);
            const hasStructuredName = Boolean(profile.firstNameEncrypted && profile.lastNameEncrypted);
            return {
                account: {
                    id: profile.user.id,
                    email: profile.user.email,
                    isActive: profile.user.isActive,
                    createdAt: profile.user.createdAt,
                    updatedAt: profile.user.updatedAt,
                },
                profile: {
                    fullName,
                    firstName: hasStructuredName ? decrypt(profile.firstNameEncrypted ?? "") : nameParts[0] ?? "",
                    middleName: hasStructuredName ? decrypt(profile.middleNameEncrypted ?? "") : nameParts.slice(1, -1).join(" "),
                    lastName: profile.lastNameEncrypted
                        ? decrypt(profile.lastNameEncrypted)
                        : nameParts.length > 1 ? nameParts[nameParts.length - 1] : "",
                    suffix: profile.suffixEncrypted ? decrypt(profile.suffixEncrypted) : "",
                    dateOfBirth: decrypt(profile.dateOfBirthEncrypted),
                    address: decrypt(profile.addressEncrypted),
                    houseNumber: profile.houseNumberEncrypted ? decrypt(profile.houseNumberEncrypted) : "",
                    street: profile.streetEncrypted ? decrypt(profile.streetEncrypted) : "",
                    purokSitio: profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted) : "",
                    barangay: profile.barangayEncrypted ? decrypt(profile.barangayEncrypted) : "",
                    cityMunicipality: profile.cityMunicipalityEncrypted ? decrypt(profile.cityMunicipalityEncrypted) : "",
                    province: profile.provinceEncrypted ? decrypt(profile.provinceEncrypted) : "",
                    postalCode: profile.postalCodeEncrypted ? decrypt(profile.postalCodeEncrypted) : "",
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
