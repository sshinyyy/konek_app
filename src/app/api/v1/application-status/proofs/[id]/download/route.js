import { ApiError, errorResponse } from "@/lib/api";
import { getSession, isStaff } from "@/lib/auth";
import { validateStoredUpload } from "@/lib/file-safety";
import { withRlsContext } from "@/lib/rls";
import { createDownloadUrl, deleteObject } from "@/lib/storage";

export async function GET(_request, context) {
    try {
        const session = await getSession();
        if (!session) {
            throw new ApiError(401, "Authentication required.");
        }
        if (!isStaff(session)) {
            throw new ApiError(403, "Staff access required.");
        }
        const { id } = await context.params;
        const proof = await withRlsContext(session, async (tx) => {
            const found = await tx.residentApplicationProof.findUnique({ where: { id } });
            if (!found || !["CLEAN", "COMPLETE"].includes(found.status)) {
                throw new ApiError(404, "Proof file not found.");
            }
            return found;
        });
        try {
            await validateStoredUpload(proof.objectKey, proof.mimeType, proof.sizeBytes);
        }
        catch (error) {
            if (error instanceof ApiError && error.status === 422) {
                await withRlsContext(session, (tx) => tx.residentApplicationProof.update({
                    where: { id },
                    data: { status: "REJECTED" },
                }));
                try {
                    await deleteObject(proof.objectKey);
                }
                catch (cleanupError) {
                    console.error("Could not remove an invalid resident application proof", {
                        proofId: id,
                        cleanupError,
                    });
                    throw new ApiError(503, "The invalid proof was blocked, but storage cleanup is pending.");
                }
            }
            throw error;
        }
        return Response.redirect(await createDownloadUrl(proof.objectKey), 302);
    }
    catch (error) {
        return errorResponse(error);
    }
}
