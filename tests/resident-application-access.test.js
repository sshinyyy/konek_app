import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    cookies: vi.fn(),
    getSession: vi.fn(),
    verifyApplicationStatusToken: vi.fn(),
    withRlsContext: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/session-token", () => ({
    APPLICATION_STATUS_COOKIE: "application-status",
    verifyApplicationStatusToken: mocks.verifyApplicationStatusToken,
}));

import { getResidentApplicationAccess } from "@/lib/resident-application";

describe("resident application status access", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.cookies.mockResolvedValue({ get: () => ({ value: "restricted-token" }) });
        mocks.verifyApplicationStatusToken.mockResolvedValue({
            userId: "resident-1",
            email: "resident@example.test",
            role: "RESIDENT",
        });
        mocks.getSession.mockResolvedValue(null);
        mocks.withRlsContext.mockResolvedValue({
            id: "resident-1",
            email: "resident@example.test",
            role: "RESIDENT",
            isActive: false,
            isRejected: false,
        });
    });

    it("resolves a valid restricted status token without creating a regular session", async () => {
        await expect(getResidentApplicationAccess()).resolves.toMatchObject({
            session: { userId: "resident-1", role: "RESIDENT" },
            account: { isActive: false, isRejected: false },
        });
        expect(mocks.getSession).not.toHaveBeenCalled();
    });

    it("rejects access when the token no longer maps to a resident account", async () => {
        mocks.withRlsContext.mockResolvedValue({
            id: "resident-1",
            email: "resident@example.test",
            role: "ADMIN",
            isActive: true,
            isRejected: false,
        });

        await expect(getResidentApplicationAccess()).resolves.toBeNull();
    });

    it("uses the regular resident session when no status token is present", async () => {
        mocks.cookies.mockResolvedValue({ get: () => undefined });
        mocks.getSession.mockResolvedValue({
            userId: "resident-1",
            email: "resident@example.test",
            role: "RESIDENT",
        });

        await expect(getResidentApplicationAccess()).resolves.toMatchObject({
            account: { role: "RESIDENT" },
        });
        expect(mocks.verifyApplicationStatusToken).not.toHaveBeenCalled();
    });
});
