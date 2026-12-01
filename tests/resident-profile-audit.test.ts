import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  withRlsContext: vi.fn(),
  updateProfile: vi.fn(),
  createAudit: vi.fn(),
  encrypt: vi.fn((value: string) => `encrypted:${value}`),
}));

vi.mock("@/lib/auth", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/rls", () => ({ withRlsContext: mocks.withRlsContext }));
vi.mock("@/lib/crypto", () => ({ encrypt: mocks.encrypt }));

import { PATCH } from "@/app/api/v1/profile/route";

describe("resident profile audit events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      userId: "resident-1",
      email: "resident@example.test",
      role: "RESIDENT",
    });
    mocks.updateProfile.mockResolvedValue({
      id: "profile-1",
      updatedAt: new Date("2026-12-01T10:00:00.000Z"),
    });
    mocks.withRlsContext.mockImplementation(async (_session, callback) =>
      callback({
        residentProfile: { update: mocks.updateProfile },
        auditLog: { create: mocks.createAudit },
      }),
    );
  });

  it("records an audit event after each successful resident profile save", async () => {
    const request = new Request("https://barangay.example.test/api/v1/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://barangay.example.test",
      },
      body: JSON.stringify({
        firstName: "Jordan",
        middleName: "",
        lastName: "Resident",
        suffix: "",
        dateOfBirth: "1990-04-12",
        houseNumber: "12",
        street: "Barangay Road",
        purokSitio: "Purok 1",
        barangay: "Banonong",
        cityMunicipality: "Dapitan City",
        province: "Zamboanga del Norte",
        postalCode: "7101",
        phone: "09123456789",
        civilStatus: "Single",
        gender: "Female",
      }),
    });

    const response = await PATCH(request);

    expect(response.status).toBe(200);
    expect(mocks.createAudit).toHaveBeenCalledWith({
      data: {
        actorId: "resident-1",
        action: "RESIDENT_PROFILE_UPDATED",
        entity: "ResidentProfile",
        entityId: "profile-1",
      },
    });
  });
});
