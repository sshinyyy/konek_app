import { beforeEach, describe, expect, it, vi } from "vitest";
const { groupBy, findMany, createRequest, createAudit } = vi.hoisted(() => ({
    groupBy: vi.fn(),
    findMany: vi.fn(),
    createRequest: vi.fn(),
    createAudit: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
    getSession: vi.fn(async () => ({
        userId: "resident-id",
        email: "resident@example.test",
        role: "RESIDENT",
    })),
    isStaff: vi.fn(() => false),
}));
vi.mock("@/lib/rls", () => ({
    withRlsContext: (_session, callback) => callback({ documentRequest: { groupBy, findMany, create: createRequest }, auditLog: { create: createAudit } }),
}));
import { GET, POST } from "@/app/api/v1/requests/route";
describe("GET /api/v1/requests", () => {
    beforeEach(() => {
        groupBy.mockReset().mockResolvedValue([{ status: "PENDING", _count: { _all: 3 } }]);
        findMany.mockReset().mockResolvedValue([]);
    });
    it("includes aggregate counts by default", async () => {
        const response = await GET(new Request("https://barangay.example.test/api/v1/requests"));
        expect(groupBy).toHaveBeenCalledOnce();
        await expect(response.json()).resolves.toMatchObject({
            counts: { PENDING: 3 },
            totalCount: 3,
            requests: [],
            nextPage: null,
        });
    });
    it("skips aggregate counts when loading a later page without a summary", async () => {
        const response = await GET(new Request("https://barangay.example.test/api/v1/requests?page=1&includeSummary=false"));
        expect(groupBy).not.toHaveBeenCalled();
        expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 50, take: 51 }));
        const body = await response.json();
        expect(body).not.toHaveProperty("counts");
        expect(body).not.toHaveProperty("totalCount");
        expect(body).toMatchObject({ requests: [], nextPage: null });
    });
});
describe("POST /api/v1/requests", () => {
    beforeEach(() => {
        createRequest.mockReset().mockResolvedValue({
            id: "request-id",
            referenceNo: "BR-2026-1234",
            type: "BARANGAY_CLEARANCE",
            status: "PENDING",
            submittedAt: new Date("2026-12-01T10:00:00.000Z"),
        });
        createAudit.mockReset().mockResolvedValue({});
    });
    it("accepts only document types included in the documented scope", async () => {
        const response = await POST(new Request("https://barangay.example.test/api/v1/requests", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
                type: "BARANGAY_CLEARANCE",
                purpose: "Employment requirement",
            }),
        }));
        expect(response.status).toBe(201);
        expect(createRequest).toHaveBeenCalledWith({
            data: expect.objectContaining({
                residentId: "resident-id",
                type: "BARANGAY_CLEARANCE",
                purpose: "Employment requirement",
            }),
            select: { id: true, referenceNo: true, type: true, status: true, submittedAt: true },
        });
        expect(createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "resident-id",
                action: "DOCUMENT_REQUEST_SUBMITTED",
                entity: "DocumentRequest",
                entityId: "request-id",
                details: { documentType: "BARANGAY_CLEARANCE", newStatus: "PENDING" },
            },
        });
    });
    it("accepts Certificate of Indigency requests", async () => {
        const response = await POST(new Request("https://barangay.example.test/api/v1/requests", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
                type: "CERTIFICATE_OF_INDIGENCY",
                purpose: "Medical assistance application",
            }),
        }));
        expect(response.status).toBe(201);
        expect(createRequest).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({ type: "CERTIFICATE_OF_INDIGENCY" }),
        }));
    });
    it("rejects new Barangay ID requests while preserving existing records", async () => {
        const response = await POST(new Request("https://barangay.example.test/api/v1/requests", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "https://barangay.example.test",
            },
            body: JSON.stringify({
                type: "BARANGAY_ID",
                purpose: "Resident identification",
            }),
        }));
        expect(response.status).toBe(400);
        expect(createRequest).not.toHaveBeenCalled();
    });
});
