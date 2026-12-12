import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getResidentApplicationAccess: vi.fn(),
    withRlsContext: vi.fn(),
    findProofs: vi.fn(),
}));

vi.mock("@/lib/resident-application", () => ({
    getResidentApplicationAccess: mocks.getResidentApplicationAccess,
    getResidentApplicationStatus: (account) => account.isActive ? "APPROVED" : account.isRejected ? "DECLINED" : "PENDING",
}));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));

import { GET } from "@/app/api/v1/application-status/route";

describe("GET /api/v1/application-status", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getResidentApplicationAccess.mockResolvedValue({
            session: { userId: "resident-1", role: "RESIDENT" },
            account: {
                id: "resident-1",
                isActive: false,
                isRejected: true,
                reviewMessage: "Please provide proof of residence.",
                createdAt: new Date("2026-12-01T10:00:00.000Z"),
            },
        });
        mocks.findProofs.mockResolvedValue([]);
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            residentApplicationProof: { findMany: mocks.findProofs },
        }));
    });

    it("returns the declined status and staff review message to the applicant", async () => {
        const response = await GET();

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
            status: "DECLINED",
            reviewMessage: "Please provide proof of residence.",
            proofs: [],
        });
        expect(response.headers.get("Cache-Control")).toBe("private, no-store");
        expect(mocks.findProofs).toHaveBeenCalledWith(expect.objectContaining({
            where: { userId: "resident-1" },
        }));
    });

    it("rejects requests without application access", async () => {
        mocks.getResidentApplicationAccess.mockResolvedValue(null);

        const response = await GET();

        expect(response.status).toBe(401);
        expect(mocks.withRlsContext).not.toHaveBeenCalled();
    });
});
