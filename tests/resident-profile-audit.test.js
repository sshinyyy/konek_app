import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findProfile: vi.fn(),
    findCurrentProfile: vi.fn(),
    updateProfile: vi.fn(),
    createAudit: vi.fn(),
    encrypt: vi.fn((value) => `encrypted:${value}`),
    decrypt: vi.fn((value) => value.replace("encrypted:", "")),
}));
vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({ encrypt: mocks.encrypt, decrypt: mocks.decrypt }));
import { GET, PATCH } from "@/app/api/v1/profile/route";
describe("resident profile audit events", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "resident-1",
            email: "resident@example.test",
            role: "RESIDENT",
        });
        mocks.updateProfile.mockResolvedValue({
            id: "profile-1",
            updatedAt: new Date("2026-12-01T10:00:00.000Z"),
        });
        mocks.findCurrentProfile.mockResolvedValue({
            firstNameEncrypted: "encrypted:Old",
            middleNameEncrypted: "encrypted:",
            lastNameEncrypted: "encrypted:Resident",
            suffixEncrypted: "encrypted:",
            dateOfBirthEncrypted: "encrypted:1980-01-01",
            streetAddressEncrypted: "encrypted:Old address",
            purokSitioEncrypted: "encrypted:",
            phoneEncrypted: "encrypted:09000000000",
            civilStatusEncrypted: "encrypted:Married",
            genderEncrypted: "encrypted:Male",
        });
        mocks.findProfile.mockResolvedValue({
            firstNameEncrypted: "encrypted:Jordan",
            middleNameEncrypted: "encrypted:",
            lastNameEncrypted: "encrypted:Resident",
            suffixEncrypted: "encrypted:",
            dateOfBirthEncrypted: "encrypted:1990-04-12",
            streetAddressEncrypted: "encrypted:",
            purokSitioEncrypted: "encrypted:Purok 1",
            barangayEncrypted: "encrypted:",
            cityMunicipalityEncrypted: "encrypted:",
            phoneEncrypted: "encrypted:09123456789",
            civilStatusEncrypted: "encrypted:Single",
            genderEncrypted: "encrypted:Female",
        });
        mocks.withRlsContext.mockImplementation(async (_session, callback) => callback({
            residentProfile: {
                findUnique: mocks.findProfile,
                findUniqueOrThrow: mocks.findCurrentProfile,
                update: mocks.updateProfile,
            },
            auditLog: { create: mocks.createAudit },
        }));
    });
    it("loads new structured addresses without requiring a house number", async () => {
        const response = await GET();
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
            address: "Purok 1",
            street: "",
            purokSitio: "Purok 1",
            legacyAddress: "",
        });
        expect(body).not.toHaveProperty("houseNumber");
    });
    it("does not repeat purok when a migrated legacy address already contains it", async () => {
        mocks.findProfile.mockResolvedValue({
            firstNameEncrypted: "encrypted:Jordan",
            middleNameEncrypted: "encrypted:",
            lastNameEncrypted: "encrypted:Resident",
            suffixEncrypted: "encrypted:",
            dateOfBirthEncrypted: "encrypted:1990-04-12",
            streetAddressEncrypted: "encrypted:Barangay Road, Purok 1",
            purokSitioEncrypted: "encrypted:Purok 1",
            phoneEncrypted: "encrypted:09123456789",
            civilStatusEncrypted: "encrypted:Single",
            genderEncrypted: "encrypted:Female",
        });

        const response = await GET();
        const body = await response.json();

        expect(body).toMatchObject({
            address: "Barangay Road, Purok 1",
            street: "Barangay Road",
            purokSitio: "Purok 1",
        });
    });
    it("records an audit event after each successful resident profile save", async () => {
        const request = new Request("https://barangay.example.test/api/v1/profile", {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
                firstName: "Jordan",
                middleName: "",
                lastName: "Resident",
                suffix: "",
                dateOfBirth: "1990-04-12",
                purokSitio: "Purok 1",
                barangay: "Banonong",
                cityMunicipality: "Dapitan City",
                phone: "09123456789",
                civilStatus: "Single",
                gender: "Female",
            }),
        });
        const response = await PATCH(request);
        expect(response.status).toBe(200);
        expect(mocks.createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "resident-1",
                action: "RESIDENT_PROFILE_UPDATED",
                entity: "ResidentProfile",
                entityId: "profile-1",
                details: {
                    changedFields: ["fullName", "dateOfBirth", "address", "phone", "civilStatus", "gender"],
                },
            },
        });
        expect(mocks.updateProfile.mock.calls[0][0].data.streetAddressEncrypted).toBe("encrypted:");
        expect(mocks.updateProfile.mock.calls[0][0].data.purokSitioEncrypted).toBe("encrypted:Purok 1");
        expect(mocks.updateProfile.mock.calls[0][0].data).not.toHaveProperty("addressEncrypted");
        expect(mocks.updateProfile.mock.calls[0][0].data).not.toHaveProperty("sitio");
        expect(mocks.updateProfile.mock.calls[0][0].data).not.toHaveProperty("houseNumberEncrypted");
    });
});
