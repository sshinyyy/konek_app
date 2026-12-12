import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findProfile: vi.fn(),
    upsertProfile: vi.fn(),
    createAudit: vi.fn(),
    encrypt: vi.fn((value) => `encrypted:${value}`),
    decrypt: vi.fn((value) => value.replace("encrypted:", "")),
}));

vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({ encrypt: mocks.encrypt, decrypt: mocks.decrypt }));

import { GET, PATCH } from "@/app/api/v1/staff/profile/route";

describe("staff profile names", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "staff-1",
            email: "staff@example.test",
            role: "STAFF",
        });
        mocks.findProfile.mockResolvedValue({
            firstNameEncrypted: "encrypted:Jordan",
            middleNameEncrypted: "encrypted:Q",
            lastNameEncrypted: "encrypted:Staff",
            jobTitle: "Barangay Secretary",
            phoneEncrypted: "encrypted:+639123456789",
        });
        mocks.upsertProfile.mockResolvedValue({});
        mocks.createAudit.mockResolvedValue({});
        mocks.withRlsContext.mockImplementation(async (_session, callback) => callback({
            staffProfile: {
                findUnique: mocks.findProfile,
                upsert: mocks.upsertProfile,
            },
            auditLog: { create: mocks.createAudit },
        }));
    });

    it("returns separate first, middle, and last names", async () => {
        const response = await GET();

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({
            firstName: "Jordan",
            middleName: "Q",
            lastName: "Staff",
            jobTitle: "Barangay Secretary",
            phone: "+639123456789",
        });
    });

    it("saves each name as encrypted data and audits changed name fields", async () => {
        mocks.findProfile.mockResolvedValue(null);
        const response = await PATCH(new Request("https://barangay.example.test/api/v1/staff/profile", {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
                firstName: "Jordan",
                middleName: "Q",
                lastName: "Staff",
                jobTitle: "Barangay Secretary",
                phone: "+639123456789",
            }),
        }));

        expect(response.status).toBe(200);
        expect(mocks.upsertProfile).toHaveBeenCalledWith({
            where: { userId: "staff-1" },
            create: {
                userId: "staff-1",
                firstNameEncrypted: "encrypted:Jordan",
                middleNameEncrypted: "encrypted:Q",
                lastNameEncrypted: "encrypted:Staff",
                jobTitle: "Barangay Secretary",
                phoneEncrypted: "encrypted:+639123456789",
            },
            update: {
                firstNameEncrypted: "encrypted:Jordan",
                middleNameEncrypted: "encrypted:Q",
                lastNameEncrypted: "encrypted:Staff",
                jobTitle: "Barangay Secretary",
                phoneEncrypted: "encrypted:+639123456789",
            },
        });
        expect(mocks.upsertProfile.mock.calls[0][0].create).not.toHaveProperty("fullNameEncrypted");
        expect(mocks.createAudit).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                details: { changedFields: ["firstName", "middleName", "lastName", "jobTitle", "phone"] },
            }),
        }));
    });
});
