import { z } from "zod";
import { decrypt } from "@/lib/crypto";

export const staffProfileSchema = z.object({
    firstName: z.string().trim().min(1).max(150),
    middleName: z.string().trim().max(80),
    lastName: z.string().trim().min(1).max(80),
    jobTitle: z.string().trim().min(2).max(150),
    phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/),
});

export function formatStaffName(profile) {
    return [profile.firstName, profile.middleName, profile.lastName].filter(Boolean).join(" ");
}

export function getStaffProfileName(profile) {
    if (!profile) {
        return "";
    }
    return formatStaffName({
        firstName: profile.firstNameEncrypted ? decrypt(profile.firstNameEncrypted) : "",
        middleName: profile.middleNameEncrypted ? decrypt(profile.middleNameEncrypted) : "",
        lastName: profile.lastNameEncrypted ? decrypt(profile.lastNameEncrypted) : "",
    });
}
