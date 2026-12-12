import { decrypt } from "@/lib/crypto";

function decryptOptional(value) {
    return value ? decrypt(value) : "";
}

export function getResidentNameParts(profile) {
    const firstName = decryptOptional(profile.firstNameEncrypted);
    const middleName = decryptOptional(profile.middleNameEncrypted);
    const lastName = decryptOptional(profile.lastNameEncrypted);
    const suffix = decryptOptional(profile.suffixEncrypted);
    if (firstName && lastName) {
        return { firstName, middleName, lastName, suffix };
    }

    const legacyParts = firstName.trim().split(/\s+/).filter(Boolean);
    let legacySuffix = suffix;
    if (!legacySuffix && legacyParts.length > 2 && legacyParts[legacyParts.length - 2].endsWith(",")) {
        legacySuffix = legacyParts[legacyParts.length - 1];
        legacyParts.splice(-2, 2, legacyParts[legacyParts.length - 2].slice(0, -1));
    }
    if (legacyParts.length > 1) {
        return {
            firstName: legacyParts[0],
            middleName: legacyParts.slice(1, -1).join(" "),
            lastName: legacyParts[legacyParts.length - 1],
            suffix: legacySuffix,
        };
    }
    return { firstName, middleName, lastName, suffix: legacySuffix };
}

export function getResidentFullName(profile) {
    const { firstName, middleName, lastName, suffix } = getResidentNameParts(profile);
    const name = [firstName, middleName, lastName].filter(Boolean).join(" ");
    return suffix ? `${name}, ${suffix}` : name;
}
