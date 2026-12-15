import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    findUpload: vi.fn(),
    findRequest: vi.fn(),
    findProof: vi.fn(),
    updateUpload: vi.fn(),
    updateProof: vi.fn(),
    validateStoredUpload: vi.fn(),
    createDownloadUrl: vi.fn(),
    deleteObject: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
    getSession: mocks.getSession,
    isStaff: () => true,
}));
vi.mock("@/lib/file-safety", () => ({ validateStoredUpload: mocks.validateStoredUpload }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/storage", () => ({
    createDownloadUrl: mocks.createDownloadUrl,
    deleteObject: mocks.deleteObject,
}));

import { GET as downloadUpload } from "@/app/api/v1/uploads/[id]/download/route";
import { GET as downloadProof } from "@/app/api/v1/application-status/proofs/[id]/download/route";

const session = { userId: "staff-id", role: "STAFF" };
const upload = {
    id: "upload-id",
    requestId: "request-id",
    objectKey: "requirements/resident-id/upload.pdf",
    mimeType: "application/pdf",
    sizeBytes: 16,
    status: "COMPLETE",
};
const proof = {
    id: "proof-id",
    objectKey: "resident-applications/resident-id/proof.png",
    mimeType: "image/png",
    sizeBytes: 128,
    status: "COMPLETE",
};

function request(path) {
    return new Request(`https://barangay.example.test${path}`);
}

describe("private document downloads without malware scanning", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(session);
        mocks.findUpload.mockResolvedValue(upload);
        mocks.findRequest.mockResolvedValue({ residentId: "resident-id" });
        mocks.findProof.mockResolvedValue(proof);
        mocks.updateUpload.mockResolvedValue(undefined);
        mocks.updateProof.mockResolvedValue(undefined);
        mocks.validateStoredUpload.mockResolvedValue(Buffer.from("synthetic-content"));
        mocks.createDownloadUrl.mockResolvedValue("https://storage.example.test/signed-file");
        mocks.deleteObject.mockResolvedValue(undefined);
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            supportingDocument: { findUnique: mocks.findUpload, update: mocks.updateUpload },
            documentRequest: { findUnique: mocks.findRequest },
            residentApplicationProof: { findUnique: mocks.findProof, update: mocks.updateProof },
        }));
    });

    it("allows staff to download a type-validated supporting upload", async () => {
        const response = await downloadUpload(request("/api/v1/uploads/upload-id/download"), {
            params: Promise.resolve({ id: upload.id }),
        });

        expect(response.status).toBe(302);
        expect(response.headers.get("location")).toBe("https://storage.example.test/signed-file");
        expect(mocks.validateStoredUpload).toHaveBeenCalledWith(upload.objectKey, upload.mimeType, upload.sizeBytes);
    });

    it("allows staff to download a type-validated residency proof", async () => {
        const response = await downloadProof(request("/api/v1/application-status/proofs/proof-id/download"), {
            params: Promise.resolve({ id: proof.id }),
        });

        expect(response.status).toBe(302);
        expect(response.headers.get("location")).toBe("https://storage.example.test/signed-file");
        expect(mocks.validateStoredUpload).toHaveBeenCalledWith(proof.objectKey, proof.mimeType, proof.sizeBytes);
    });

    it("rejects and deletes a supporting upload whose signature is invalid", async () => {
        mocks.validateStoredUpload.mockRejectedValue(new ApiError(422, "Invalid file."));

        const response = await downloadUpload(request("/api/v1/uploads/upload-id/download"), {
            params: Promise.resolve({ id: upload.id }),
        });

        expect(response.status).toBe(422);
        expect(mocks.updateUpload).toHaveBeenCalledWith({
            where: { id: upload.id },
            data: { status: "REJECTED" },
        });
        expect(mocks.deleteObject).toHaveBeenCalledWith(upload.objectKey);
    });
});
