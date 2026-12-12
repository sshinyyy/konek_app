import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
    transaction: vi.fn(),
    executeRaw: vi.fn(),
    createUser: vi.fn(),
    createProfile: vi.fn(),
    createAudit: vi.fn(),
    rateLimitResponse: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitResponse: mocks.rateLimitResponse }));
vi.mock("@/lib/crypto", () => ({ encrypt: (value) => `encrypted:${value}` }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "password-hash") } }));
import { POST } from "@/app/api/v1/auth/register/route";
const validRegistration = {
    email: "Resident@Example.test",
    password: "A-strong-password-123",
    firstName: "Jordan",
    middleName: "",
    lastName: "Resident",
    suffix: "",
    dateOfBirth: "1990-04-12",
    purokSitio: "Sitio Uno",
    phone: "09123456789",
    civilStatus: "Single",
    gender: "Female",
    privacyAcknowledged: true,
};
function registrationRequest(body) {
    return new Request("https://barangay.example.test/api/v1/auth/register", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Origin: "https://barangay.example.test",
        },
        body: JSON.stringify(body),
    });
}
describe("POST /api/v1/auth/register", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.rateLimitResponse.mockResolvedValue(null);
        mocks.createUser.mockResolvedValue({
            id: "00000000-0000-4000-8000-000000000001",
            email: "resident@example.test",
            role: "RESIDENT",
        });
        mocks.createProfile.mockResolvedValue({});
        mocks.createAudit.mockResolvedValue({});
        mocks.transaction.mockImplementation(async (operation) => operation({
            $executeRaw: mocks.executeRaw,
            user: { create: mocks.createUser },
            residentProfile: { create: mocks.createProfile },
            auditLog: { create: mocks.createAudit },
        }));
    });
    it("creates an inactive resident and grants application-status access without a resident session", async () => {
        const response = await POST(registrationRequest(validRegistration));
        expect(response.status).toBe(201);
        await expect(response.json()).resolves.toMatchObject({
            email: "resident@example.test",
            role: "RESIDENT",
            pendingApproval: true,
        });
        const cookies = response.headers.get("set-cookie");
        expect(cookies).toContain("konekbrgy_application=");
        expect(cookies).toContain("konekbrgy_session=;");
        expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ role: "RESIDENT", isActive: false }),
        }));
        expect(mocks.createProfile).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                streetAddressEncrypted: "encrypted:",
                purokSitioEncrypted: "encrypted:Sitio Uno",
                genderEncrypted: "encrypted:Female",
                firstNameEncrypted: "encrypted:Jordan",
                lastNameEncrypted: "encrypted:Resident",
            }),
        }));
        expect(mocks.createProfile.mock.calls[0][0].data).not.toHaveProperty("fullNameEncrypted");
        expect(mocks.createProfile.mock.calls[0][0].data).not.toHaveProperty("houseNumberEncrypted");
        expect(mocks.createProfile.mock.calls[0][0].data).not.toHaveProperty("addressEncrypted");
        expect(mocks.createProfile.mock.calls[0][0].data).not.toHaveProperty("sitio");
    });
    it("requires a supported gender before creating a resident account", async () => {
        const response = await POST(registrationRequest({ ...validRegistration, gender: undefined }));
        expect(response.status).toBe(400);
        expect(mocks.createUser).not.toHaveBeenCalled();
        expect(mocks.createProfile).not.toHaveBeenCalled();
    });
});
