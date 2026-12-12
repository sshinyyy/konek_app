import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    withRlsContext: vi.fn(),
    findProfile: vi.fn(),
}));

vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({
    decrypt: (value) => value.replace("encrypted:", ""),
}));

import { getAdministratorDisplayName } from "@/lib/admin-display-name";

describe("administrator display name", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            staffProfile: { findUnique: mocks.findProfile },
        }));
    });

    it("uses the administrator's saved profile name", async () => {
        mocks.findProfile.mockResolvedValue({
            firstNameEncrypted: "encrypted:Binchii",
            middleNameEncrypted: "encrypted:J.",
            lastNameEncrypted: "encrypted:Shayne",
        });

        await expect(getAdministratorDisplayName({ userId: "admin-1" })).resolves.toBe("Binchii J. Shayne");
    });

    it("uses a role label rather than exposing email when no profile exists", async () => {
        mocks.findProfile.mockResolvedValue(null);

        await expect(getAdministratorDisplayName({ userId: "admin-1" })).resolves.toBe("Administrator");
    });
});
