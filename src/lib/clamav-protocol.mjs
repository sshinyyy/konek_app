import { createConnection } from "node:net";

const CHUNK_SIZE = 64 * 1024;

export class ClamAvError extends Error {
    constructor(reason, code) {
        super("ClamAV scan failed.");
        this.name = "ClamAvError";
        this.reason = reason;
        this.code = code;
    }
}

function parseScannerResponse(response) {
    const result = response.replace(/\0+$/, "").trim();
    if (result === "stream: OK") {
        return "CLEAN";
    }
    if (/^stream: .+ FOUND$/.test(result)) {
        return "INFECTED";
    }
    throw new ClamAvError("invalid_response");
}

export function scanClamAvInStream(bytes, { host, port, timeoutMs }) {
    return new Promise((resolve, reject) => {
        const socket = createConnection({ host, port });
        let response = "";
        let settled = false;
        const timeout = setTimeout(() => {
            finish(() => reject(new ClamAvError("timeout")));
        }, timeoutMs);

        function finish(callback) {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timeout);
            socket.destroy();
            callback();
        }

        function handleResponse() {
            let result;
            try {
                result = parseScannerResponse(response);
            }
            catch (error) {
                finish(() => reject(error instanceof ClamAvError ? error : new ClamAvError("invalid_response")));
                return;
            }
            finish(() => resolve(result));
        }

        socket.on("connect", () => {
            try {
                socket.write("zINSTREAM\0");
                for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_SIZE) {
                    const chunk = bytes.subarray(offset, Math.min(offset + CHUNK_SIZE, bytes.byteLength));
                    const length = Buffer.alloc(4);
                    length.writeUInt32BE(chunk.byteLength);
                    socket.write(length);
                    socket.write(chunk);
                }
                socket.end(Buffer.alloc(4));
            }
            catch (error) {
                finish(() => reject(new ClamAvError("connection", error?.code)));
            }
        });
        socket.on("data", (chunk) => {
            response += chunk.toString("utf8");
            if (response.length > 4096) {
                finish(() => reject(new ClamAvError("invalid_response")));
            }
            else if (response.includes("\0")) {
                handleResponse();
            }
        });
        socket.on("end", () => {
            if (!settled) {
                handleResponse();
            }
        });
        socket.on("error", (error) => {
            finish(() => reject(new ClamAvError("connection", error?.code)));
        });
    });
}
