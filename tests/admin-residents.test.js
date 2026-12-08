import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    withRlsContext: vi.fn(),
    countAccounts: vi.fn(),
    countPendingApprovals: vi.fn(),
    countProfileChanges: vi.fn(),
    groupResidentsBySitio: vi.fn(),
    groupRequestsByStatus: vi.fn(),
    groupRequestsByType: vi.fn(),
    countMonthlyRequests: vi.fn(),
    countCertificatesIssuedThisMonth: vi.fn(),
    findResidents: vi.fn(),
    findProfile: vi.fn(),
    createAudit: vi.fn(),
    decrypt: vi.fn((value) => `decrypted:${value}`),
}));
vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({ decrypt: mocks.decrypt }));
import { GET as getDetail } from "@/app/api/v1/admin/residents/[id]/route";
import { GET as getResidents } from "@/app/api/v1/admin/residents/route";
import { GET as getSummary } from "@/app/api/v1/admin/residents/summary/route";
describe("admin resident endpoints", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue({
            userId: "admin-1",
            email: "admin@example.test",
            role: "ADMIN",
        });
        mocks.countAccounts.mockResolvedValue(24);
        mocks.countPendingApprovals.mockResolvedValue(6);
        mocks.countProfileChanges.mockResolvedValue(9);
        mocks.groupResidentsBySitio.mockResolvedValue([
            { sitio: "Sitio Uno", _count: { _all: 15 } },
            { sitio: null, _count: { _all: 9 } },
        ]);
        mocks.groupRequestsByStatus.mockResolvedValue([
            { status: "PENDING", _count: { _all: 3 } },
            { status: "ISSUED", _count: { _all: 7 } },
        ]);
        mocks.groupRequestsByType.mockResolvedValue([
            { type: "BARANGAY_CLEARANCE", _count: { _all: 5 } },
        ]);
        mocks.countMonthlyRequests.mockResolvedValue(2);
        mocks.countCertificatesIssuedThisMonth.mockResolvedValue(4);
        mocks.findResidents.mockResolvedValue([{
                id: "00000000-0000-4000-8000-000000000001",
                email: "resident@example.test",
                isActive: true,
                isRejected: false,
                createdAt: new Date("2026-11-01T10:00:00.000Z"),
                profile: { fullNameEncrypted: "resident-name", sitio: "Sitio Uno" },
            }]);
        mocks.findProfile.mockResolvedValue({
            id: "00000000-0000-4000-8000-000000000002",
            userId: "00000000-0000-4000-8000-000000000001",
            fullNameEncrypted: "resident-name",
            dateOfBirthEncrypted: "date-of-birth",
            addressEncrypted: "address",
            phoneEncrypted: "phone",
            civilStatusEncrypted: "civil-status",
            genderEncrypted: "gender",
            firstNameEncrypted: "first-name",
            middleNameEncrypted: "middle-name",
            lastNameEncrypted: "last-name",
            suffixEncrypted: "suffix",
            houseNumberEncrypted: "house",
            streetEncrypted: "street",
            purokSitioEncrypted: "purok",
            barangayEncrypted: "barangay",
            cityMunicipalityEncrypted: "city",
            provinceEncrypted: "province",
            postalCodeEncrypted: "postal-code",
            createdAt: new Date("2026-10-01T10:00:00.000Z"),
            updatedAt: new Date("2026-11-01T10:00:00.000Z"),
            user: {
                id: "00000000-0000-4000-8000-000000000001",
                email: "resident@example.test",
                role: "RESIDENT",
                isActive: true,
                isRejected: false,
                createdAt: new Date("2026-10-01T10:00:00.000Z"),
                updatedAt: new Date("2026-11-01T10:00:00.000Z"),
            },
        });
        mocks.withRlsContext.mockImplementation(async (_session, callback) => callback({
            user: {
                count: vi.fn(({ where }) => where.isActive === false ? mocks.countPendingApprovals() : mocks.countAccounts()),
                findMany: mocks.findResidents,
            },
            auditLog: { count: mocks.countProfileChanges, create: mocks.createAudit },
            residentProfile: { findUnique: mocks.findProfile, groupBy: mocks.groupResidentsBySitio },
            documentRequest: {
                groupBy: vi.fn(({ by }) => by[0] === "status" ? mocks.groupRequestsByStatus() : mocks.groupRequestsByType()),
                count: mocks.countMonthlyRequests,
            },
            issuedDocument: { count: mocks.countCertificatesIssuedThisMonth },
        }));
    });
    it("returns account and profile-change totals to admins", async () => {
        const response = await getSummary();
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body).toEqual({
            accountCount: 24,
            pendingApprovalCount: 6,
            profileChangeCount: 9,
            residentsBySitio: [
                { sitio: "Sitio Uno", count: 15 },
                { sitio: "Not specified", count: 9 },
            ],
            requestCounts: { PENDING: 3, ISSUED: 7 },
            requestTypeCounts: { BARANGAY_CLEARANCE: 5 },
            requestTrends: expect.arrayContaining([
                expect.objectContaining({ month: expect.stringMatching(/^\d{4}-\d{2}$/), count: 2 }),
            ]),
            certificatesIssuedThisMonth: 4,
        });
        expect(body.requestTrends).toHaveLength(6);
        expect(mocks.countAccounts).toHaveBeenCalledOnce();
        expect(mocks.countPendingApprovals).toHaveBeenCalledOnce();
        expect(mocks.groupRequestsByStatus).toHaveBeenCalledOnce();
        expect(mocks.groupRequestsByType).toHaveBeenCalledOnce();
        expect(mocks.countMonthlyRequests).toHaveBeenCalledTimes(6);
        expect(mocks.countCertificatesIssuedThisMonth).toHaveBeenCalledOnce();
        expect(mocks.countProfileChanges).toHaveBeenCalledWith({
            where: { action: "RESIDENT_PROFILE_UPDATED", entity: "ResidentProfile" },
        });
    });
    it("returns a resident directory with decrypted display names", async () => {
        const request = new Request("https://barangay.example.test/api/v1/admin/residents?q=resident%40example.test");
        const response = await getResidents(request);
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.residents[0]).toMatchObject({
            id: "00000000-0000-4000-8000-000000000001",
            email: "resident@example.test",
            isRejected: false,
            fullName: "decrypted:resident-name",
            sitio: "Sitio Uno",
        });
        expect(body.nextCursor).toBeNull();
        expect(mocks.findResidents).toHaveBeenCalledWith(expect.objectContaining({
            where: { role: "RESIDENT", email: { contains: "resident@example.test", mode: "insensitive" } },
            take: 51,
        }));
    });
    it("filters resident accounts by sitio and approval status", async () => {
        const request = new Request("https://barangay.example.test/api/v1/admin/residents?sitio=Uno&status=pending");
        const response = await getResidents(request);
        expect(response.status).toBe(200);
        expect(mocks.findResidents).toHaveBeenCalledWith(expect.objectContaining({
            where: {
                role: "RESIDENT",
                isActive: false,
                isRejected: false,
                profile: { is: { sitio: { contains: "Uno", mode: "insensitive" } } },
            },
        }));
    });
    it("filters declined resident accounts separately from pending approvals", async () => {
        const request = new Request("https://barangay.example.test/api/v1/admin/residents?status=rejected");
        const response = await getResidents(request);
        expect(response.status).toBe(200);
        expect(mocks.findResidents).toHaveBeenCalledWith(expect.objectContaining({
            where: { role: "RESIDENT", isRejected: true },
        }));
    });
    it("returns a resident's full profile and records administrator access", async () => {
        const response = await getDetail(new Request("https://barangay.example.test/api/v1/admin/residents/00000000-0000-4000-8000-000000000001"), {
            params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }),
        });
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.account.email).toBe("resident@example.test");
        expect(body.account.isRejected).toBe(false);
        expect(body.profile).toMatchObject({
            fullName: "decrypted:resident-name",
            firstName: "decrypted:first-name",
            phone: "decrypted:phone",
        });
        expect(body.profile).not.toHaveProperty("houseNumber");
        expect(mocks.createAudit).toHaveBeenCalledWith({
            data: {
                actorId: "admin-1",
                action: "RESIDENT_PROFILE_VIEWED",
                entity: "ResidentProfile",
                entityId: "00000000-0000-4000-8000-000000000002",
                details: { sectionsViewed: ["account", "residentProfile", "contact", "address"] },
            },
        });
    });
    it("denies resident directory access to non-admins", async () => {
        mocks.getSession.mockResolvedValue({
            userId: "00000000-0000-4000-8000-000000000001",
            email: "resident@example.test",
            role: "RESIDENT",
        });
        const response = await getResidents(new Request("https://barangay.example.test/api/v1/admin/residents"));
        expect(response.status).toBe(403);
        expect(mocks.withRlsContext).not.toHaveBeenCalled();
    });
});
