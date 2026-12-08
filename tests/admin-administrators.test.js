import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    queryRaw: vi.fn(),
    countAdministrators: vi.fn(),
    findAdministrators: vi.fn(),
    createAdministrator: vi.fn(),
    createAudit: vi.fn(),
    hash: vi.fn(async () => "hashed-password"),
}));

vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("bcryptjs", () => ({ default: { hash: mocks.hash } }));

import { GET, POST } from "@/app/api/v1/admin/administrators/route";

function createRequest(body) {
    return new Request("https://barangay.example.test/api/v1/admin/administrators", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Origin: "https://barangay.example.test",
        },
        body: JSON.stringify(body),
    });
}

describe("administrator account management", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "admin-id",
            email: "admin@example.test",
            role: "ADMIN",
        });
        mocks.findAdministrators.mockResolvedValue([
            { id: "admin-id", email: "admin@example.test", isActive: true, createdAt: new Date("2026-10-01T10:00:00.000Z") },
        ]);
        mocks.countAdministrators.mockResolvedValue(1);
        mocks.createAdministrator.mockResolvedValue({
            id: "new-admin-id",
            email: "new-admin@example.test",
            isActive: true,
            createdAt: new Date("2026-12-08T10:00:00.000Z"),
        });
        mocks.queryRaw.mockResolvedValue([]);
        mocks.createAudit.mockResolvedValue({});
        mocks.withRlsContext.mockImplementation(async (_session, operation) => operation({
            $queryRaw: mocks.queryRaw,
            user: {
                findMany: mocks.findAdministrators,
                count: mocks.countAdministrators,
                create: mocks.createAdministrator,
            },
            auditLog: { create: mocks.createAudit },
        }));
    });

    it("lists all administrator accounts and returns the fixed capacity", async () => {
        const response = await GET();
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
            count: 1,
            limit: 5,
            administrators: [{ id: "admin-id", email: "admin@example.test", isActive: true }],
        });
        expect(mocks.countAdministrators).not.toHaveBeenCalled();
        expect(response.headers.get("Cache-Control")).toContain("no-store");
    });

    it("creates an administrator within the cap and records the action", async () => {
        const response = await POST(createRequest({
            email: " New-Admin@Example.Test ",
            password: "Asecurepassword123",
        }));
        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body).toMatchObject({ id: "new-admin-id", email: "new-admin@example.test" });
        expect(body).not.toHaveProperty("passwordHash");
        expect(mocks.queryRaw).toHaveBeenCalledOnce();
        expect(mocks.countAdministrators).toHaveBeenCalledWith({ where: { role: "ADMIN" } });
        expect(mocks.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(mocks.countAdministrators.mock.invocationCallOrder[0]);
        expect(mocks.createAdministrator).toHaveBeenCalledWith({
            data: {
                email: "new-admin@example.test",
                passwordHash: "hashed-password",
                role: "ADMIN",
            },
            select: { id: true, email: true, isActive: true, createdAt: true },
        });
        expect(mocks.createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "admin-id",
                action: "ADMIN_ACCOUNT_CREATED",
                entity: "User",
                entityId: "new-admin-id",
                details: { accountRole: "ADMIN" },
            },
        });
    });

    it("counts disabled accounts and refuses a sixth administrator", async () => {
        mocks.countAdministrators.mockResolvedValue(5);
        const response = await POST(createRequest({
            email: "sixth@example.test",
            password: "Asecurepassword123",
        }));
        const body = await response.json();

        expect(response.status).toBe(409);
        expect(body.error).toContain("five-account administrator limit");
        expect(mocks.createAdministrator).not.toHaveBeenCalled();
        expect(mocks.createAudit).not.toHaveBeenCalled();
    });

    it("rejects account creation by non-administrators", async () => {
        mocks.getSession.mockResolvedValue({
            userId: "staff-id",
            email: "staff@example.test",
            role: "STAFF",
        });
        const response = await POST(createRequest({
            email: "new-admin@example.test",
            password: "Asecurepassword123",
        }));

        expect(response.status).toBe(403);
        expect(mocks.withRlsContext).not.toHaveBeenCalled();
    });

    it("rejects passwords that do not meet the minimum policy", async () => {
        const response = await POST(createRequest({
            email: "new-admin@example.test",
            password: "short123",
        }));

        expect(response.status).toBe(400);
        expect(mocks.hash).not.toHaveBeenCalled();
        expect(mocks.createAdministrator).not.toHaveBeenCalled();
    });
});
