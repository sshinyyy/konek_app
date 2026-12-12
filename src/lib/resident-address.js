import { decrypt } from "@/lib/crypto";

export function getResidentStreet(profile) {
    const street = profile.streetAddressEncrypted ? decrypt(profile.streetAddressEncrypted) : "";
    const purokSitio = profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted) : "";
    const localitySuffix = purokSitio ? `, ${purokSitio}` : "";
    if (street && localitySuffix && street.toLowerCase().endsWith(localitySuffix.toLowerCase())) {
        return street.slice(0, -localitySuffix.length);
    }
    return street;
}

export function getResidentAddress(profile) {
    const street = getResidentStreet(profile);
    const purokSitio = profile.purokSitioEncrypted ? decrypt(profile.purokSitioEncrypted) : "";
    return [street, purokSitio].filter(Boolean).join(", ");
}
