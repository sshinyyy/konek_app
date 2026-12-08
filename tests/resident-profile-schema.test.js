import { describe, expect, it } from "vitest";
import { formatResidentAddress, formatResidentName, residentProfileSchema } from "@/lib/resident-profile-schema";
const validProfile = {
    firstName: "Jordan",
    middleName: "Q",
    lastName: "Resident",
    suffix: "",
    dateOfBirth: "1990-04-12",
    houseNumber: "12",
    street: "Barangay Road",
    purokSitio: "Purok 1",
    barangay: "Banonong",
    cityMunicipality: "Dapitan City",
    province: "Zamboanga del Norte",
    postalCode: "7101",
    phone: "09123456789",
    civilStatus: "Single",
};
describe("resident profile schema", () => {
    it.each(["Male", "Female"])("accepts %s as a gender choice", (gender) => {
        expect(residentProfileSchema.safeParse({ ...validProfile, gender }).success).toBe(true);
    });
    it("requires a supported gender choice", () => {
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "" }).success).toBe(false);
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "Other" }).success).toBe(false);
    });
    it("requires core address components while allowing the other address parts to be omitted", () => {
        expect(residentProfileSchema.safeParse({
            ...validProfile,
            houseNumber: "",
            street: "",
            province: "",
            postalCode: "",
            gender: "Male",
        }).success).toBe(true);
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "Male", purokSitio: "" }).success).toBe(false);
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "Male", postalCode: "710" }).success).toBe(false);
    });
    it("does not require selecting the barangay, city, or province for local addresses", () => {
        expect(residentProfileSchema.safeParse({
            firstName: validProfile.firstName,
            middleName: validProfile.middleName,
            lastName: validProfile.lastName,
            suffix: validProfile.suffix,
            dateOfBirth: validProfile.dateOfBirth,
            houseNumber: validProfile.houseNumber,
            street: validProfile.street,
            purokSitio: validProfile.purokSitio,
            phone: validProfile.phone,
            civilStatus: validProfile.civilStatus,
            gender: "Male",
        }).success).toBe(true);
    });
    it("requires an 11-digit mobile number", () => {
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "Male", phone: "0912345678" }).success).toBe(false);
        expect(residentProfileSchema.safeParse({ ...validProfile, gender: "Male", phone: "+639123456789" }).success).toBe(false);
    });
    it("formats the entered name and local address for document workflows", () => {
        expect(formatResidentName(validProfile)).toBe("Jordan Q Resident");
        expect(formatResidentAddress(validProfile)).toBe("12, Barangay Road, Purok 1");
    });
    it("omits blank optional address parts when formatting an address", () => {
        expect(formatResidentAddress({
            ...validProfile,
            houseNumber: "",
            street: "",
            province: "",
            postalCode: "",
        })).toBe("Purok 1");
    });
    it("includes an optional suffix in the formatted resident name", () => {
        expect(formatResidentName({ ...validProfile, suffix: "Jr." })).toBe("Jordan Q Resident, Jr.");
        expect(residentProfileSchema.safeParse({ ...validProfile, suffix: "123456789012345678901", gender: "Male" }).success).toBe(false);
    });
});
