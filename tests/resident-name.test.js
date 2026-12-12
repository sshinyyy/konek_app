import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/crypto", () => ({
    decrypt: (value) => value.replace("encrypted:", ""),
}));

import { getResidentFullName, getResidentNameParts } from "@/lib/resident-name";

describe("resident name fields", () => {
    it("formats encrypted structured names including middle name and suffix", () => {
        const profile = {
            firstNameEncrypted: "encrypted:Jordan",
            middleNameEncrypted: "encrypted:Quinn",
            lastNameEncrypted: "encrypted:Resident",
            suffixEncrypted: "encrypted:Jr.",
        };

        expect(getResidentFullName(profile)).toBe("Jordan Quinn Resident, Jr.");
        expect(getResidentNameParts(profile)).toEqual({
            firstName: "Jordan",
            middleName: "Quinn",
            lastName: "Resident",
            suffix: "Jr.",
        });
    });

    it("splits a preserved legacy full name stored in the first-name field", () => {
        const profile = {
            firstNameEncrypted: "encrypted:Jordan Quinn Resident",
            middleNameEncrypted: null,
            lastNameEncrypted: null,
            suffixEncrypted: null,
        };

        expect(getResidentNameParts(profile)).toEqual({
            firstName: "Jordan",
            middleName: "Quinn",
            lastName: "Resident",
            suffix: "",
        });
    });

    it("preserves the suffix separator when splitting legacy names", () => {
        expect(getResidentNameParts({
            firstNameEncrypted: "encrypted:Jordan Resident, Jr.",
            middleNameEncrypted: null,
            lastNameEncrypted: null,
            suffixEncrypted: null,
        })).toEqual({
            firstName: "Jordan",
            middleName: "",
            lastName: "Resident",
            suffix: "Jr.",
        });
    });
});
