import { afterAll, describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/crypto";
const originalEncryptionKey = process.env.DATA_ENCRYPTION_KEY;
process.env.DATA_ENCRYPTION_KEY = "11".repeat(32);
afterAll(() => {
    if (originalEncryptionKey === undefined) {
        delete process.env.DATA_ENCRYPTION_KEY;
    }
    else {
        process.env.DATA_ENCRYPTION_KEY = originalEncryptionKey;
    }
});
describe("encrypted values", () => {
    it("round-trips an empty optional value", () => {
        expect(decrypt(encrypt(""))).toBe("");
    });
    it("rejects values missing required format segments", () => {
        expect(() => decrypt("not-encrypted")).toThrow("Encrypted value has an invalid format");
    });
});
