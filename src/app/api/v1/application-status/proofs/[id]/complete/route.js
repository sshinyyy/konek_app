import { ApiError, assertSameOrigin, errorResponse } from "@/lib/api";
import { getResidentApplicationAccess, getResidentApplicationStatus } from "@/lib/resident-application";
import { fileExtensionForMime, validateStoredUpload } from "@/lib/file-safety";
import { scanForMalware } from "@/lib/malware-scan";
import { rateLimitResponse } from "@/lib/rate-limit";
import { withRlsContext } from "@/lib/rls";
import { deleteObject, uploadObject } from "@/lib/storage";

async function rejectProof(proof, session) {
    await withRlsContext(session, (tx) => tx.residentApplicationProof.update({
        where: { id: proof.id },
        data: { status: "REJECTED" },
    }));
    try {
        await deleteObject(proof.objectKey);
    }
    catch (error) {
        console.error("Could not remove a rejected resident application proof", { proofId: proof.id, error });
        throw new ApiError(503, "The invalid file was rejected, but storage cleanup is pending.");
    }
}

export async function POST(request, context) {
    try {
        assertSameOrigin(request);
        const access = await getResidentApplicationAccess();
        if (!access) {
            throw new ApiError(401, "Sign in to complete your proof upload.");
        }
        if (getResidentApplicationStatus(access.account) !== "PENDING") {
            throw new ApiError(409, "Your application is no longer pending.");
        }
        const limited = await rateLimitResponse(request, "upload", access.account.id);
        if (limited) {
            return limited;
        }
        const { id } = await context.params;
        const proof = await withRlsContext(access.session, (tx) => tx.residentApplicationProof.findFirst({
            where: { id, userId: access.account.id },
        }));
        if (!proof) {
            throw new ApiError(404, "Uploaded proof not found.");
        }
        if (proof.status === "CLEAN") {
            return Response.json({ ok: true });
        }
        if (proof.status === "REJECTED") {
            throw new ApiError(409, "This uploaded file was rejected.");
        }
        let bytes;
        try {
            bytes = await validateStoredUpload(proof.objectKey, proof.mimeType, proof.sizeBytes);
        }
        catch (error) {
            if (error instanceof ApiError && error.status === 422) {
                await rejectProof(proof, access.session);
            }
            throw error;
        }
        const scanResult = await scanForMalware(bytes);
        if (scanResult === "INFECTED") {
            await rejectProof(proof, access.session);
            throw new ApiError(422, "The uploaded file did not pass the security scan.");
        }
        const extension = fileExtensionForMime(proof.mimeType);
        const storedObjectKey = `resident-applications/${access.account.id}/${proof.id}.${extension}`;
        await uploadObject(storedObjectKey, bytes, proof.mimeType);
        await withRlsContext(access.session, (tx) => tx.residentApplicationProof.update({
            where: { id: proof.id },
            data: { objectKey: storedObjectKey, status: "CLEAN" },
        }));
        let cleanupPending = false;
        try {
            await deleteObject(proof.objectKey);
        }
        catch (error) {
            cleanupPending = true;
            console.error("Could not remove a completed resident proof from quarantine", { proofId: proof.id, error });
        }
        return Response.json({ ok: true, cleanupPending });
    }
    catch (error) {
        return errorResponse(error);
    }
}
