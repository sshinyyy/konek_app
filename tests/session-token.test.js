import { afterEach, describe, expect, it, vi } from "vitest";

import {
    createApplicationStatusToken,
    createSessionToken,
    verifyApplicationStatusToken,
    verifySessionToken,
} from "@/lib/session-token";

describe("application status tokens", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("keeps a restricted status token from authenticating as a resident session", async () => {
        vi.stubEnv("SESSION_SECRET", "test-session-secret-with-more-than-32-characters");
        const session = {
            userId: "00000000-0000-4000-8000-000000000001",
            email: "resident@example.test",
            role: "RESIDENT",
        };
        const token = await createApplicationStatusToken(session);

        await expect(verifyApplicationStatusToken(token)).resolves.toEqual(session);
        await expect(verifySessionToken(token)).resolves.toBeNull();
    });

    it("keeps ordinary sessions out of the application-status token verifier", async () => {
        vi.stubEnv("SESSION_SECRET", "test-session-secret-with-more-than-32-characters");
        const session = {
            userId: "00000000-0000-4000-8000-000000000001",
            email: "resident@example.test",
            role: "RESIDENT",
        };
        const token = await createSessionToken(session);

        await expect(verifySessionToken(token)).resolves.toEqual(session);
        await expect(verifyApplicationStatusToken(token)).resolves.toBeNull();
    });
});
