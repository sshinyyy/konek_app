"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";

type ResidentProfileData = {
  account: {
    id: string;
    email: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  };
  profile: {
    fullName: string;
    firstName: string;
    middleName: string;
    lastName: string;
    suffix: string;
    dateOfBirth: string;
    address: string;
    houseNumber: string;
    street: string;
    purokSitio: string;
    barangay: string;
    cityMunicipality: string;
    province: string;
    postalCode: string;
    phone: string;
    civilStatus: string;
    gender: string;
    createdAt: string;
    updatedAt: string;
  };
};

function displayDate(value: string) {
  return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-[#f8faf7] px-3 py-2.5">
      <dt className="text-[9px] font-semibold uppercase tracking-wide text-[#89958d]">{label}</dt>
      <dd className="mt-1 break-words text-[11px] text-[#3d4d42]">{value || "Not provided"}</dd>
    </div>
  );
}

export function AdminResidentDetail({ residentId }: { residentId: string }) {
  const [resident, setResident] = useState<ResidentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/v1/admin/residents/${residentId}`, { cache: "no-store", signal: controller.signal });
        const result = await readJsonResponse<ResidentProfileData & { error?: string }>(response, "The resident profile could not be loaded.");
        if (!response.ok) throw new Error(result.error ?? "The resident profile could not be loaded.");
        setResident(result);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "The resident profile could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [residentId]);

  return (
    <div className="mx-auto max-w-[1000px]">
      <Link className="button-secondary mb-5 min-h-[34px] px-3 text-[10px]" href="/admin/residents"><ArrowLeft size={13} /> Resident directory</Link>
      {loading && <p className="flex items-center gap-2 py-10 text-[12px] text-[#859189]"><LoaderCircle className="animate-spin" size={15} />Loading resident profile…</p>}
      {error && <p aria-live="polite" className="rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[12px] text-[#a14d3d]">{error}</p>}
      {resident && <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eff4ef] text-[#60836e]"><UserRound size={19} /></span>
            <div><p className="eyebrow">RESIDENT PROFILE</p><h1 className="mt-1 text-[24px] font-semibold tracking-[-.03em] text-[#2e4135]">{resident.profile.fullName}</h1><p className="mt-1 text-[11px] text-[#7d8981]">{resident.account.email}</p></div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${resident.account.isActive ? "bg-[#eef6ef] text-[#588166]" : "bg-[#fff3f0] text-[#a46b5c]"}`}>{resident.account.isActive ? "Active account" : "Disabled account"}</span>
        </div>
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#e5ebe4] bg-[#f7faf6] px-3 py-2.5 text-[10px] leading-5 text-[#6c7b70]">
          <LockKeyhole className="mt-0.5 shrink-0 text-[#63836e]" size={13} />
          <p>Resident details are confidential. This profile access is recorded in the administration activity log.</p>
        </div>
        <section className="card mb-4 p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Personal information</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="First name" value={resident.profile.firstName} />
            <ProfileField label="Middle name" value={resident.profile.middleName} />
            <ProfileField label="Last name" value={resident.profile.lastName} />
            <ProfileField label="Suffix" value={resident.profile.suffix} />
            <ProfileField label="Date of birth" value={resident.profile.dateOfBirth} />
            <ProfileField label="Gender" value={resident.profile.gender} />
            <ProfileField label="Civil status" value={resident.profile.civilStatus} />
            <ProfileField label="Mobile number" value={resident.profile.phone} />
          </dl>
        </section>
        <section className="card mb-4 p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Address</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="House / building / unit" value={resident.profile.houseNumber} />
            <ProfileField label="Street" value={resident.profile.street} />
            <ProfileField label="Purok / sitio" value={resident.profile.purokSitio} />
            <ProfileField label="Barangay" value={resident.profile.barangay} />
            <ProfileField label="City / municipality" value={resident.profile.cityMunicipality} />
            <ProfileField label="Province" value={resident.profile.province} />
            <ProfileField label="Postal code" value={resident.profile.postalCode} />
            <ProfileField label="Formatted address" value={resident.profile.address} />
          </dl>
        </section>
        <section className="card p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Account details</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="Email" value={resident.account.email} />
            <ProfileField label="Account created" value={displayDate(resident.account.createdAt)} />
            <ProfileField label="Account updated" value={displayDate(resident.account.updatedAt)} />
            <ProfileField label="Profile created" value={displayDate(resident.profile.createdAt)} />
            <ProfileField label="Last profile update" value={displayDate(resident.profile.updatedAt)} />
          </dl>
        </section>
      </>}
    </div>
  );
}
