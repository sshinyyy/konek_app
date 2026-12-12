import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { UserRole } from "@prisma/client";
import { decrypt, encrypt } from "@/lib/crypto";
import { getResidentAddress, getResidentStreet } from "@/lib/resident-address";
import { withRlsContext } from "@/lib/rls";
import { formatResidentAddress, formatResidentName, residentProfileSchema } from "@/lib/resident-profile-schema";
export async function GET() {
    try {
        const session = await getSession();
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (session.role !== UserRole.RESIDENT)
            throw new ApiError(403, "Resident access required.");
        const profile = await withRlsContext(session, (tx) => tx.residentProfile.findUnique({ where: { userId: session.userId } }));
        if (!profile)
            throw new ApiError(404, "Resident profile not found.");
        const fullName = decrypt(profile.fullNameEncrypted);
        const nameParts = fullName.trim().split(/\s+/);
        const hasStructuredName = Boolean(profile.firstNameEncrypted && profile.lastNameEncrypted);
        const hasStructuredAddress = Boolean(profile.streetAddressEncrypted || profile.purokSitioEncrypted || profile.barangayEncrypted || profile.cityMunicipalityEncrypted);
        return Response.json({
            firstName: hasStructuredName ? decrypt(profile.firstNameEncrypted ?? "") : nameParts[0] ?? "",
            middleName: hasStructuredName ? decrypt(profile.middleNameEncrypted ?? "") : nameParts.slice(1, -1).join(" "),
            lastName: profile.lastNameEncrypted
                ? decrypt(profile.lastNameEncrypted)
                : nameParts.length > 1 ? nameParts[nameParts.length - 1] : "",
            suffix: profile.suffixEncrypted ? decrypt(profile.suffixEncrypted) : "",
            dateOfBirth: decrypt(profile.dateOfBirthEncrypted),
            address: getResidentAddress(profile),
            street: getResidentStreet(profile),
            purokSitio: profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted) : "",
            barangay: profile.barangayEncrypted ? decrypt(profile.barangayEncrypted) : "",
            cityMunicipality: profile.cityMunicipalityEncrypted ? decrypt(profile.cityMunicipalityEncrypted) : "",
            phone: decrypt(profile.phoneEncrypted),
            civilStatus: decrypt(profile.civilStatusEncrypted),
            gender: profile.genderEncrypted ? decrypt(profile.genderEncrypted) : "",
            legacyAddress: hasStructuredAddress ? "" : getResidentAddress(profile),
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
        if (!session)
            throw new ApiError(401, "Authentication required.");
        if (session.role !== UserRole.RESIDENT)
            throw new ApiError(403, "Resident access required.");
        const parsed = residentProfileSchema.safeParse(await readJson(request));
        if (!parsed.success)
            throw new ApiError(400, "Please check your profile details.");
        const value = parsed.data;
        const fullName = formatResidentName(value);
        const address = formatResidentAddress(value);
        const updatedAt = await withRlsContext(session, async (tx) => {
            const current = await tx.residentProfile.findUniqueOrThrow({
                where: { userId: session.userId },
                select: {
                    fullNameEncrypted: true,
                    dateOfBirthEncrypted: true,
                    streetAddressEncrypted: true,
                    purokSitioEncrypted: true,
                    phoneEncrypted: true,
                    civilStatusEncrypted: true,
                    genderEncrypted: true,
                },
            });
            const changedFields = [
                ...(decrypt(current.fullNameEncrypted) !== fullName ? ["fullName"] : []),
                ...(decrypt(current.dateOfBirthEncrypted) !== value.dateOfBirth ? ["dateOfBirth"] : []),
                ...(getResidentAddress(current) !== address ? ["address"] : []),
                ...(decrypt(current.phoneEncrypted) !== value.phone ? ["phone"] : []),
                ...(decrypt(current.civilStatusEncrypted) !== value.civilStatus ? ["civilStatus"] : []),
                ...((current.genderEncrypted ? decrypt(current.genderEncrypted) : "") !== value.gender ? ["gender"] : []),
            ];
            const profile = await tx.residentProfile.update({
                where: { userId: session.userId },
                data: {
                    fullNameEncrypted: encrypt(fullName),
                    dateOfBirthEncrypted: encrypt(value.dateOfBirth),
                    streetAddressEncrypted: encrypt(value.street),
                    firstNameEncrypted: encrypt(value.firstName),
                    middleNameEncrypted: encrypt(value.middleName),
                    lastNameEncrypted: encrypt(value.lastName),
                    suffixEncrypted: encrypt(value.suffix),
                    purokSitioEncrypted: encrypt(value.purokSitio),
                    barangayEncrypted: encrypt(value.barangay),
                    cityMunicipalityEncrypted: encrypt(value.cityMunicipality),
                    phoneEncrypted: encrypt(value.phone),
                    civilStatusEncrypted: encrypt(value.civilStatus),
                    genderEncrypted: encrypt(value.gender),
                },
                select: { id: true, updatedAt: true },
            });
            await tx.auditLog.create({
                data: {
                    actorId: session.userId,
                    action: "RESIDENT_PROFILE_UPDATED",
                    entity: "ResidentProfile",
                    entityId: profile.id,
                    details: { changedFields },
                },
            });
            return profile.updatedAt;
        });
        return Response.json({ updatedAt });
    }
    catch (error) {
        return errorResponse(error);
    }
}
