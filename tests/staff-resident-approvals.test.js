import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findResidents: vi.fn(),
    countPendingResidents: vi.fn(),
    findResident: vi.fn(),
    updateResidents: vi.fn(),
    createAudit: vi.fn(),
    decrypt: vi.fn((value) => value.startsWith("encrypted:") ? value.slice("encrypted:".length) : `decrypted:${value}`),
}));
vi.mock("@/lib/auth", () => ({
    getSession: mocks.getSession,
    isStaff: (session) => session?.role === "STAFF" || session?.role === "ADMIN",
}));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({ decrypt: mocks.decrypt }));
import { PATCH as activateResident } from "@/app/api/v1/staff/residents/[id]/activation/route";
import { PATCH as declineResident } from "@/app/api/v1/staff/residents/[id]/decision/route";
import { GET } from "@/app/api/v1/staff/residents/route";
const residentId = "00000000-0000-4000-8000-000000000001";
describe("staff resident account approvals", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "staff-id",
            email: "staff@example.test",
            role: "STAFF",
        });
        mocks.findResidents.mockResolvedValue([{
                id: residentId,
                email: "resident@example.test",
                createdAt: new Date("2026-11-01T10:00:00.000Z"),
                profile: {
                    firstNameEncrypted: "resident-name",
                    middleNameEncrypted: null,
                    lastNameEncrypted: null,
                    suffixEncrypted: null,
                    streetAddressEncrypted: "encrypted:street",
                    purokSitioEncrypted: "encrypted:Sitio Uno",
                },
                applicationProofs: [{
                    id: "proof-1",
                    fileName: "proof-of-residence.pdf",
                    status: "CLEAN",
                    createdAt: new Date("2026-11-02T10:00:00.000Z"),
                }],
            }]);
            mocks.countPendingResidents.mockResolvedValue(1);
        mocks.findResident.mockResolvedValue({ isActive: false, isRejected: false });
        mocks.updateResidents.mockResolvedValue({ count: 1 });
        mocks.createAudit.mockResolvedValue({});
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            user: {
                findMany: mocks.findResidents,
                count: mocks.countPendingResidents,
                findFirst: mocks.findResident,
                updateMany: mocks.updateResidents,
            },
            auditLog: { create: mocks.createAudit },
        }));
    });
    it("lists inactive resident accounts with only review information", async () => {
        const response = await GET();
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.pendingCount).toBe(1);
        expect(body.residents[0]).toMatchObject({
            id: residentId,
            email: "resident@example.test",
            fullName: "decrypted:resident-name",
            localAddress: "street, Sitio Uno",
            sitio: "Sitio Uno",
            proofs: [{
                id: "proof-1",
                fileName: "proof-of-residence.pdf",
                status: "CLEAN",
            }],
        });
        expect(mocks.findResidents).toHaveBeenCalledWith(expect.objectContaining({
            where: { role: "RESIDENT", isActive: false, isRejected: false },
        }));
    });
    it("activates only a pending resident and audits the staff approval", async () => {
        const response = await activateResident(new Request(`https://barangay.example.test/api/v1/staff/residents/${residentId}/activation`, {
            method: "PATCH",
            headers: { Origin: "https://barangay.example.test" },
        }), { params: Promise.resolve({ id: residentId }) });
        expect(response.status).toBe(200);
        expect(mocks.updateResidents).toHaveBeenCalledWith({
            where: { id: residentId, role: "RESIDENT", isActive: false, isRejected: false },
            data: { isActive: true, reviewMessage: null },
        });
        expect(mocks.createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "staff-id",
                action: "RESIDENT_ACCOUNT_APPROVED",
                entity: "User",
                entityId: residentId,
                details: { previousStatus: "PENDING_APPROVAL", newStatus: "ACTIVE" },
            },
        });
    });
    it("does not activate an already active account", async () => {
        mocks.findResident.mockResolvedValue({ isActive: true, isRejected: false });
        const response = await activateResident(new Request(`https://barangay.example.test/api/v1/staff/residents/${residentId}/activation`, {
            method: "PATCH",
            headers: { Origin: "https://barangay.example.test" },
        }), { params: Promise.resolve({ id: residentId }) });
        expect(response.status).toBe(409);
        expect(mocks.updateResidents).not.toHaveBeenCalled();
        expect(mocks.createAudit).not.toHaveBeenCalled();
    });
    it("allows administrators to use the resident approval endpoint", async () => {
        mocks.getSession.mockResolvedValue({
            userId: "admin-id",
            email: "admin@example.test",
            role: "ADMIN",
        });
        const response = await activateResident(new Request(`https://barangay.example.test/api/v1/staff/residents/${residentId}/activation`, {
            method: "PATCH",
            headers: { Origin: "https://barangay.example.test" },
        }), { params: Promise.resolve({ id: residentId }) });
        expect(response.status).toBe(200);
        expect(mocks.createAudit).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ actorId: "admin-id", action: "RESIDENT_ACCOUNT_APPROVED" }),
        }));
    });
    it("allows staff to decline a pending resident with a reason", async () => {
        const response = await declineResident(new Request(`https://barangay.example.test/api/v1/staff/residents/${residentId}/decision`, {
            method: "PATCH",
            headers: {
                Origin: "https://barangay.example.test",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ action: "decline", reason: "Please submit valid proof of residence." }),
        }), { params: Promise.resolve({ id: residentId }) });
        expect(response.status).toBe(200);
        expect(mocks.updateResidents).toHaveBeenCalledWith({
            where: { id: residentId, role: "RESIDENT", isActive: false, isRejected: false },
            data: { isRejected: true, reviewMessage: "Please submit valid proof of residence." },
        });
        expect(mocks.createAudit).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ actorId: "staff-id", action: "RESIDENT_ACCOUNT_DECLINED" }),
        }));
    });
    it("does not activate an account that has already been declined", async () => {
        mocks.findResident.mockResolvedValue({ isActive: false, isRejected: true });
        const response = await activateResident(new Request(`https://barangay.example.test/api/v1/staff/residents/${residentId}/activation`, {
            method: "PATCH",
            headers: { Origin: "https://barangay.example.test" },
        }), { params: Promise.resolve({ id: residentId }) });
        expect(response.status).toBe(409);
        expect(mocks.updateResidents).not.toHaveBeenCalled();
    });
    it("keeps declined accounts out of the staff pending queue", async () => {
        await GET();
        expect(mocks.findResidents).toHaveBeenCalledWith(expect.objectContaining({
            where: { role: "RESIDENT", isActive: false, isRejected: false },
        }));
    });
});
