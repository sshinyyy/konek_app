import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
let client;
function getBucket() {
    const bucket = process.env.S3_BUCKET;
    if (!bucket)
        throw new Error("S3_BUCKET is not configured");
    return bucket;
}
function getClient() {
    if (client)
        return client;
    const { S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
    if (!S3_ENDPOINT || !S3_REGION || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
        throw new Error("S3-compatible storage is not fully configured");
    }
    client = new S3Client({
        endpoint: S3_ENDPOINT,
        region: S3_REGION,
        forcePathStyle: true,
        credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    });
    return client;
}
export async function createUploadUrl(key, contentType, sizeBytes) {
    const command = new PutObjectCommand({
        Bucket: getBucket(),
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
    });
    return getSignedUrl(getClient(), command, { expiresIn: 300 });
}
export async function uploadPdf(key, content) {
    await getClient().send(new PutObjectCommand({
        Bucket: getBucket(),
        Key: key,
        Body: content,
        ContentType: "application/pdf",
    }));
}
export async function uploadObject(key, content, contentType) {
    await getClient().send(new PutObjectCommand({
        Bucket: getBucket(),
        Key: key,
        Body: content,
        ContentType: contentType,
        ContentLength: content.byteLength,
    }));
}
export async function createDownloadUrl(key) {
    return getSignedUrl(getClient(), new GetObjectCommand({ Bucket: getBucket(), Key: key }), { expiresIn: 60 });
}
export async function objectExists(key) {
    try {
        await getClient().send(new HeadObjectCommand({ Bucket: getBucket(), Key: key }));
        return true;
    }
    catch (error) {
        if (error instanceof Error && "$metadata" in error) {
            const status = error.$metadata
                ?.httpStatusCode;
            if (status === 404)
                return false;
        }
        throw error;
    }
}
export async function getObjectMetadata(key) {
    try {
        const result = await getClient().send(new HeadObjectCommand({ Bucket: getBucket(), Key: key }));
        return { contentLength: result.ContentLength, contentType: result.ContentType };
    }
    catch (error) {
        if (error instanceof Error && "$metadata" in error) {
            const status = error.$metadata
                ?.httpStatusCode;
            if (status === 404)
                return null;
        }
        throw error;
    }
}
export async function copyObject(sourceKey, destinationKey) {
    const copySource = `${getBucket()}/${sourceKey.split("/").map(encodeURIComponent).join("/")}`;
    await getClient().send(new CopyObjectCommand({
        Bucket: getBucket(),
        Key: destinationKey,
        CopySource: copySource,
    }));
}
export async function downloadObject(key) {
    const result = await getClient().send(new GetObjectCommand({ Bucket: getBucket(), Key: key }));
    if (!result.Body)
        throw new Error(`Object ${key} has no response body`);
    return result.Body.transformToByteArray();
}
export async function deleteObject(key) {
    await getClient().send(new DeleteObjectCommand({ Bucket: getBucket(), Key: key }));
}
