import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { getResidentApplicationAccess, getResidentApplicationStatus } from "@/lib/resident-application";
import { fileExtensionForMime, MAX_SUPPORTING_FILE_BYTES } from "@/lib/file-safety";
import { rateLimitResponse } from "@/lib/rate-limit";
import { withRlsContext } from "@/lib/rls";
import { createUploadUrl } from "@/lib/storage";

const schema = z.object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
    sizeBytes: z.number().int().min(1).max(MAX_SUPPORTING_FILE_BYTES),
});

export async function POST(request) {
    try {
        assertSameOrigin(request);
        const access = await getResidentApplicationAccess();
        if (!access) {
            throw new ApiError(401, "Sign in to upload residency proof.");
        }
        if (getResidentApplicationStatus(access.account) !== "PENDING") {
            throw new ApiError(409, "Residency proof can only be uploaded while your application is pending.");
        }
        const limited = await rateLimitResponse(request, "upload", access.account.id);
        if (limited) {
            return limited;
        }
        const parsed = schema.safeParse(await readJson(request));
        if (!parsed.success) {
            throw new ApiError(400, "Choose a PDF, JPG, PNG, or WebP file up to 10 MB.");
        }
        const input = parsed.data;
        const uploadId = randomUUID();
        const extension = fileExtensionForMime(input.mimeType);
        const objectKey = `quarantine/resident-applications/${access.account.id}/${uploadId}.${extension}`;
        const uploadUrl = await createUploadUrl(objectKey, input.mimeType, input.sizeBytes);
        const proof = await withRlsContext(access.session, async (tx) => {
            const pendingAccount = await tx.user.findFirst({
                where: { id: access.account.id, isActive: false, isRejected: false },
                select: { id: true },
            });
            if (!pendingAccount) {
                throw new ApiError(409, "Your application is no longer pending.");
            }
            const proofCount = await tx.residentApplicationProof.count({
                where: { userId: access.account.id, status: { not: "REJECTED" } },
            });
            if (proofCount >= 5) {
                throw new ApiError(409, "You have reached the limit of five supporting files.");
            }
            return tx.residentApplicationProof.create({
                data: {
                    id: uploadId,
                    userId: access.account.id,
                    objectKey,
                    fileName: input.fileName,
                    mimeType: input.mimeType,
                    sizeBytes: input.sizeBytes,
                },
                select: { id: true, fileName: true },
            });
        });
        return Response.json({ ...proof, uploadUrl }, { status: 201 });
    }
    catch (error) {
        return errorResponse(error);
    }
}
