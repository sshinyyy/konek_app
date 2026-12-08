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
    it("creates an inactive resident and returns pending approval without a session cookie", async () => {
        const response = await POST(new Request("https://barangay.example.test/api/v1/auth/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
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
                privacyAcknowledged: true,
            }),
        }));
        expect(response.status).toBe(201);
        await expect(response.json()).resolves.toMatchObject({
            email: "resident@example.test",
            role: "RESIDENT",
            pendingApproval: true,
        });
        expect(response.headers.get("set-cookie")).toBeNull();
        expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ role: "RESIDENT", isActive: false }),
        }));
        expect(mocks.createProfile).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                addressEncrypted: "encrypted:Sitio Uno",
                sitio: "Sitio Uno",
                streetAddressEncrypted: "encrypted:",
                streetEncrypted: "encrypted:",
            }),
        }));
        expect(mocks.createProfile.mock.calls[0][0].data).not.toHaveProperty("houseNumberEncrypted");
    });
});
