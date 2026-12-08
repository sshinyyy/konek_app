import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    transaction: vi.fn(),
    executeRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: {
        $transaction: mocks.transaction,
    },
}));

import { withRlsContext } from "@/lib/rls";

describe("RLS transaction context", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.transaction.mockImplementation(async (operation) => operation({
            $executeRaw: mocks.executeRaw,
        }));
        mocks.executeRaw.mockResolvedValue(1);
    });

    it("keeps RLS settings and the operation inside a transaction with sufficient limits", async () => {
        const session = { userId: "user-1", role: "ADMIN" };
        const operation = vi.fn().mockResolvedValue("result");

        await expect(withRlsContext(session, operation)).resolves.toBe("result");

        expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), {
            maxWait: 5_000,
            timeout: 15_000,
        });
        expect(mocks.executeRaw).toHaveBeenCalledOnce();
        expect(operation).toHaveBeenCalledWith({ $executeRaw: mocks.executeRaw });
    });
});
