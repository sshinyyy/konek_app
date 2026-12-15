import { afterEach, describe, expect, it, vi } from "vitest";
import { createScannerGateway } from "../scanner-gateway/server.mjs";

const token = "gateway-secret-that-is-long-enough-123456";

async function withGateway(scanBytes, run) {
    const server = createScannerGateway({ token, scanBytes });
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") {
        await new Promise((resolve) => server.close(() => resolve()));
        throw new Error("The scanner gateway did not bind to a TCP port.");
    }
    try {
        await run(`http://127.0.0.1:${address.port}/scan`);
    }
    finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("scanner HTTPS gateway handler", () => {
    it("requires the bearer token before reading or scanning a file", async () => {
        const scanBytes = vi.fn();
        await withGateway(scanBytes, async (url) => {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/octet-stream" },
                body: Buffer.from("synthetic"),
            });
            expect(response.status).toBe(401);
            expect(scanBytes).not.toHaveBeenCalled();
        });
    });

    it("returns only the clean or infected scan result", async () => {
        const scanBytes = vi.fn().mockResolvedValue("CLEAN");
        await withGateway(scanBytes, async (url) => {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/octet-stream",
                },
                body: Buffer.from("synthetic"),
            });
            expect(response.status).toBe(200);
            await expect(response.json()).resolves.toEqual({ result: "CLEAN" });
            expect(scanBytes).toHaveBeenCalledWith(Buffer.from("synthetic"));
            expect(response.headers.get("Cache-Control")).toBe("no-store");
        });
    });

    it("fails closed when the local daemon fails", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        await withGateway(() => {
            const error = new Error("scanner unavailable");
            error.reason = "connection";
            error.code = "ECONNREFUSED";
            throw error;
        }, async (url) => {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/octet-stream",
                },
                body: Buffer.from("synthetic"),
            });
            expect(response.status).toBe(503);
            await expect(response.json()).resolves.toEqual({
                error: "Malware scanning is temporarily unavailable.",
            });
            expect(console.error).toHaveBeenCalledWith("ClamAV gateway scan failed", {
                reason: "connection",
                code: "ECONNREFUSED",
            });
        });
    });
});
