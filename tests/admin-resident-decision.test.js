import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findResident: vi.fn(),
    updateResident: vi.fn(),
    createAudit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
    getSession: mocks.getSession,
    isStaff: (session) => session?.role === "STAFF" || session?.role === "ADMIN",
}));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));

import { PATCH } from "@/app/api/v1/admin/residents/[id]/decision/route";

const residentId = "00000000-0000-4000-8000-000000000001";

function request(body) {
    return new Request(`https://barangay.example.test/api/v1/admin/residents/${residentId}/decision`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Origin: "https://barangay.example.test",
        },
        body: JSON.stringify(body),
    });
}

describe("administrator resident account decisions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "admin-id",
            email: "admin@example.test",
            role: "ADMIN",
        });
        mocks.findResident.mockResolvedValue({ isActive: false, isRejected: false });
        mocks.updateResident.mockResolvedValue({ count: 1 });
        mocks.createAudit.mockResolvedValue({});
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            user: {
                findFirst: mocks.findResident,
                updateMany: mocks.updateResident,
            },
            auditLog: { create: mocks.createAudit },
        }));
    });

    it("marks a pending account declined and records the administrator and reason", async () => {
        const response = await PATCH(request({ action: "decline", reason: "Please submit a valid proof of residence." }), {
            params: Promise.resolve({ id: residentId }),
        });

        expect(response.status).toBe(200);
        expect(mocks.updateResident).toHaveBeenCalledWith({
            where: { id: residentId, role: "RESIDENT", isActive: false, isRejected: false },
            data: { isRejected: true, reviewMessage: "Please submit a valid proof of residence." },
        });
        expect(mocks.createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "admin-id",
                action: "RESIDENT_ACCOUNT_DECLINED",
                entity: "User",
                entityId: residentId,
                details: {
                    previousStatus: "PENDING_APPROVAL",
                    newStatus: "DECLINED",
                    reason: "Please submit a valid proof of residence.",
                },
            },
        });
    });

    it("requires a decline reason", async () => {
        const response = await PATCH(request({ action: "decline", reason: " " }), {
            params: Promise.resolve({ id: residentId }),
        });

        expect(response.status).toBe(400);
        expect(mocks.updateResident).not.toHaveBeenCalled();
    });

    it("prevents residents from declining accounts", async () => {
        mocks.getSession.mockResolvedValue({
            userId: "resident-id",
            email: "resident@example.test",
            role: "RESIDENT",
        });
        const response = await PATCH(request({ action: "decline", reason: "Not eligible." }), {
            params: Promise.resolve({ id: residentId }),
        });

        expect(response.status).toBe(403);
        expect(mocks.withRlsContext).not.toHaveBeenCalled();
    });

    it("does not decline an active resident account", async () => {
        mocks.findResident.mockResolvedValue({ isActive: true, isRejected: false });
        const response = await PATCH(request({ action: "decline", reason: "Not eligible." }), {
            params: Promise.resolve({ id: residentId }),
        });

        expect(response.status).toBe(409);
        expect(mocks.updateResident).not.toHaveBeenCalled();
    });
});
