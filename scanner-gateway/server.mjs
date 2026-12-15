import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { scanClamAvInStream } from "../src/lib/clamav-protocol.mjs";
import { MAX_SUPPORTING_FILE_BYTES } from "../src/lib/supporting-file-constraints.mjs";

const DEFAULT_CLAMAV_HOST = "127.0.0.1";
const DEFAULT_CLAMAV_PORT = 3310;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_GATEWAY_PORT = 8080;
const MAX_ACTIVE_SCANS = 2;

function jsonResponse(response, status, body) {
    response.writeHead(status, {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
    });
    response.end(JSON.stringify(body));
}

function authorized(request, token) {
    const expected = Buffer.from(`Bearer ${token}`);
    const provided = Buffer.from(request.headers.authorization ?? "");
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function readBody(request) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        let settled = false;
        request.on("data", (chunk) => {
            if (settled) {
                return;
            }
            size += chunk.length;
            if (size > MAX_SUPPORTING_FILE_BYTES) {
                settled = true;
                reject(Object.assign(new Error("File too large."), { status: 413 }));
                request.resume();
                return;
            }
            chunks.push(chunk);
        });
        request.on("end", () => {
            if (!settled) {
                resolve(Buffer.concat(chunks, size));
            }
        });
        request.on("error", (error) => {
            if (!settled) {
                settled = true;
                reject(error);
            }
        });
    });
}

export function createScannerGateway({ token, scanBytes }) {
    if (!token || Buffer.byteLength(token) < 32) {
        throw new Error("SCANNER_PROXY_TOKEN must contain at least 32 bytes.");
    }
    if (typeof scanBytes !== "function") {
        throw new Error("A ClamAV scan function is required.");
    }

    let activeScans = 0;
    const server = createServer(async (request, response) => {
        if (request.url !== "/scan") {
            jsonResponse(response, 404, { error: "Not found." });
            return;
        }
        if (request.method !== "POST") {
            response.setHeader("Allow", "POST");
            jsonResponse(response, 405, { error: "Method not allowed." });
            return;
        }
        if (!authorized(request, token)) {
            request.resume();
            jsonResponse(response, 401, { error: "Authentication required." });
            return;
        }
        if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/octet-stream") {
            request.resume();
            jsonResponse(response, 415, { error: "Use application/octet-stream." });
            return;
        }
        const contentLength = Number(request.headers["content-length"]);
        if (Number.isFinite(contentLength) && contentLength > MAX_SUPPORTING_FILE_BYTES) {
            request.resume();
            jsonResponse(response, 413, { error: "File exceeds the allowed size." });
            return;
        }
        if (activeScans >= MAX_ACTIVE_SCANS) {
            request.resume();
            jsonResponse(response, 503, { error: "Scanner is busy." });
            return;
        }

        activeScans += 1;
        try {
            const bytes = await readBody(request);
            if (bytes.byteLength === 0) {
                jsonResponse(response, 400, { error: "File body is empty." });
                return;
            }
            const result = await scanBytes(bytes);
            if (result !== "CLEAN" && result !== "INFECTED") {
                throw Object.assign(new Error("Unexpected scanner result."), { reason: "invalid_result" });
            }
            jsonResponse(response, 200, { result });
        }
        catch (error) {
            if (error?.status === 413) {
                jsonResponse(response, 413, { error: "File exceeds the allowed size." });
                return;
            }
            console.error("ClamAV gateway scan failed", {
                reason: error?.reason ?? "internal_error",
                code: error?.code ?? undefined,
            });
            jsonResponse(response, 503, { error: "Malware scanning is temporarily unavailable." });
        }
        finally {
            activeScans -= 1;
        }
    });
    server.headersTimeout = 10_000;
    server.requestTimeout = 5 * 60_000;
    server.timeout = 5 * 60_000;
    server.keepAliveTimeout = 5_000;
    return server;
}

function readIntegerEnv(name, fallback, min, max) {
    const value = Number(process.env[name] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${name} is invalid.`);
    }
    return value;
}

function start() {
    const token = process.env.SCANNER_PROXY_TOKEN?.trim();
    if (!token || Buffer.byteLength(token) < 32) {
        throw new Error("Set SCANNER_PROXY_TOKEN to a random secret of at least 32 bytes.");
    }
    const clamav = {
        host: process.env.CLAMAV_HOST?.trim() || DEFAULT_CLAMAV_HOST,
        port: readIntegerEnv("CLAMAV_PORT", DEFAULT_CLAMAV_PORT, 1, 65_535),
        timeoutMs: readIntegerEnv("CLAMAV_TIMEOUT_MS", DEFAULT_TIMEOUT_MS, 1, 60_000),
    };
    const port = readIntegerEnv("SCANNER_PROXY_PORT", DEFAULT_GATEWAY_PORT, 1, 65_535);
    const server = createScannerGateway({
        token,
        scanBytes: (bytes) => scanClamAvInStream(bytes, clamav),
    });
    server.listen(port, "127.0.0.1", () => {
        console.info(`ClamAV HTTPS gateway upstream listening on 127.0.0.1:${port}.`);
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    start();
}
