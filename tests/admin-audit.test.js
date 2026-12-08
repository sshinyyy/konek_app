import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findAuditLogs: vi.fn(),
    countAdminActions: vi.fn(),
    findVerifications: vi.fn(),
    findUsers: vi.fn(),
    findRequests: vi.fn(),
    findProfiles: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
import { GET } from "@/app/api/v1/admin/audit/route";
describe("admin audit endpoint", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "admin-1",
            email: "admin@example.test",
            role: "ADMIN",
        });
        mocks.findAuditLogs.mockResolvedValue([{
                id: "recent-action",
                action: "DOCUMENT_ISSUED",
                entity: "DocumentRequest",
                entityId: "request-1",
                details: { documentType: "CERTIFICATE_OF_INDIGENCY", newStatus: "ISSUED" },
                actor: { email: "admin@example.test", role: "ADMIN" },
            }]);
        mocks.findVerifications.mockResolvedValue([{
                id: "scan-1",
                isAuthentic: true,
                verifiedAt: new Date("2026-12-01T10:00:00.000Z"),
                document: { referenceNo: "BR-2026-0001", type: "CERTIFICATE_OF_INDIGENCY" },
            }]);
        mocks.countAdminActions.mockResolvedValue(72);
        mocks.findUsers.mockResolvedValue([]);
        mocks.findRequests.mockResolvedValue([{ id: "request-1", referenceNo: "BR-2026-0001" }]);
        mocks.findProfiles.mockResolvedValue([]);
        mocks.withRlsContext.mockImplementation(async (_session, callback) => callback({
            auditLog: {
                findMany: mocks.findAuditLogs,
                count: mocks.countAdminActions,
            },
            qRVerificationLog: { findMany: mocks.findVerifications },
            user: { findMany: mocks.findUsers },
            documentRequest: { findMany: mocks.findRequests },
            residentProfile: { findMany: mocks.findProfiles },
        }));
    });
    it("returns the all-time action count and resolves the affected request", async () => {
        const response = await GET();
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.audit).toHaveLength(1);
        expect(body.audit[0].details).toEqual({
            documentType: "CERTIFICATE_OF_INDIGENCY",
            newStatus: "ISSUED",
        });
        expect(body.adminActionCount).toBe(72);
        expect(body.audit[0].target).toEqual({
            kind: "DOCUMENT_REQUEST",
            label: "BR-2026-0001",
        });
        expect(body.audit[0].actor).toEqual({
            email: "admin@example.test",
            role: "ADMIN",
        });
        expect(mocks.findRequests).toHaveBeenCalledWith({
            where: { id: { in: ["request-1"] } },
            select: { id: true, referenceNo: true },
        });
        expect(mocks.findVerifications).toHaveBeenCalledWith({
            take: 40,
            orderBy: { verifiedAt: "desc" },
            select: {
                id: true,
                isAuthentic: true,
                verifiedAt: true,
                document: { select: { referenceNo: true, type: true } },
            },
        });
        expect(mocks.countAdminActions).toHaveBeenCalledWith({
            where: { actor: { is: { role: "ADMIN" } } },
        });
    });
    it("resolves resident profile activity to the resident email", async () => {
        mocks.findAuditLogs.mockResolvedValue([{
                id: "profile-view",
                action: "RESIDENT_PROFILE_VIEWED",
                entity: "ResidentProfile",
                entityId: "profile-1",
                actor: { email: "admin@example.test", role: "ADMIN" },
            }]);
        mocks.findProfiles.mockResolvedValue([{
                id: "profile-1",
                user: { email: "resident@example.test" },
            }]);
        const response = await GET();
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.audit[0].target).toEqual({
            kind: "RESIDENT_PROFILE",
            label: "resident@example.test",
        });
        expect(mocks.findProfiles).toHaveBeenCalledWith({
            where: { id: { in: ["profile-1"] } },
            select: { id: true, user: { select: { email: true } } },
        });
    });
});
