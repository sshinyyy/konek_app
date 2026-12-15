import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";

const mocks = vi.hoisted(() => ({
    getResidentApplicationAccess: vi.fn(),
    withRlsContext: vi.fn(),
    findProof: vi.fn(),
    updateProof: vi.fn(),
    validateStoredUpload: vi.fn(),
    scanForMalware: vi.fn(),
    rateLimitResponse: vi.fn(),
    uploadObject: vi.fn(),
    deleteObject: vi.fn(),
}));

vi.mock("@/lib/resident-application", () => ({
    getResidentApplicationAccess: mocks.getResidentApplicationAccess,
    getResidentApplicationStatus: () => "PENDING",
}));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/file-safety", () => ({
    fileExtensionForMime: () => "png",
    validateStoredUpload: mocks.validateStoredUpload,
}));
vi.mock("@/lib/malware-scan", () => ({ scanForMalware: mocks.scanForMalware }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitResponse: mocks.rateLimitResponse }));
vi.mock("@/lib/storage", () => ({
    deleteObject: mocks.deleteObject,
    uploadObject: mocks.uploadObject,
}));

import { POST } from "@/app/api/v1/application-status/proofs/[id]/complete/route";

const proof = {
    id: "proof-id",
    userId: "resident-id",
    objectKey: "quarantine/resident-applications/resident-id/proof-id.png",
    fileName: "residency-proof.png",
    mimeType: "image/png",
    sizeBytes: 128,
    status: "PENDING",
};

function request() {
    return new Request(`https://barangay.example.test/api/v1/application-status/proofs/${proof.id}/complete`, {
        method: "POST",
        headers: { Origin: "https://barangay.example.test" },
    });
}

describe("POST /api/v1/application-status/proofs/:id/complete", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getResidentApplicationAccess.mockResolvedValue({
            session: { userId: proof.userId, role: "RESIDENT" },
            account: { id: proof.userId, isActive: false, isRejected: false },
        });
        mocks.findProof.mockResolvedValue(proof);
        mocks.updateProof.mockResolvedValue({});
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            residentApplicationProof: {
                findFirst: mocks.findProof,
                update: mocks.updateProof,
            },
        }));
        mocks.validateStoredUpload.mockResolvedValue(Buffer.from("synthetic image content"));
        mocks.scanForMalware.mockResolvedValue("CLEAN");
        mocks.rateLimitResponse.mockResolvedValue(null);
    });

    it("promotes a clean proof and removes its quarantine object", async () => {
        const response = await POST(request(), { params: Promise.resolve({ id: proof.id }) });

        expect(response.status).toBe(200);
        expect(mocks.scanForMalware).toHaveBeenCalledOnce();
        expect(mocks.uploadObject).toHaveBeenCalledWith(
            `resident-applications/${proof.userId}/${proof.id}.png`,
            expect.any(Uint8Array),
            proof.mimeType,
        );
        expect(mocks.updateProof).toHaveBeenCalledWith({
            where: { id: proof.id },
            data: {
                objectKey: `resident-applications/${proof.userId}/${proof.id}.png`,
                status: "CLEAN",
            },
        });
        expect(mocks.deleteObject).toHaveBeenCalledWith(proof.objectKey);
    });

    it("leaves a proof quarantined and retryable when scanning fails", async () => {
        mocks.scanForMalware.mockRejectedValue(new ApiError(503, "Malware scanning is temporarily unavailable."));

        const response = await POST(request(), { params: Promise.resolve({ id: proof.id }) });

        expect(response.status).toBe(503);
        expect(mocks.updateProof).not.toHaveBeenCalled();
        expect(mocks.uploadObject).not.toHaveBeenCalled();
        expect(mocks.deleteObject).not.toHaveBeenCalled();
    });

    it("rejects and deletes a malware-positive proof", async () => {
        mocks.scanForMalware.mockResolvedValue("INFECTED");

        const response = await POST(request(), { params: Promise.resolve({ id: proof.id }) });

        expect(response.status).toBe(422);
        expect(mocks.updateProof).toHaveBeenCalledWith({
            where: { id: proof.id },
            data: { status: "REJECTED" },
        });
        expect(mocks.deleteObject).toHaveBeenCalledWith(proof.objectKey);
        expect(mocks.uploadObject).not.toHaveBeenCalled();
    });
});
