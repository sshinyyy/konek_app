"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, Check, CircleAlert, FileCog, LoaderCircle, LockKeyhole, Plus, RefreshCw, ShieldCheck, UserCheck, UserRoundX, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { AdminResidentsList } from "@/components/admin-residents";

type Staff = { id: string; email: string; isActive: boolean; createdAt: string };
type Settings = {
  name: string;
  municipality: string;
  province: string;
  captainName: string | null;
  officeAddress: string | null;
  contactNumber: string | null;
  certificateValidityDays: number;
  sealObjectKey: string | null;
  signatureObjectKey: string | null;
};
type AuditDetails = {
  accountRole?: string;
  changedFields?: string[];
  previousStatus?: string;
  newStatus?: string;
  documentType?: string;
  validUntil?: string;
  sectionsViewed?: string[];
};
type Audit = {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  details: AuditDetails | null;
  actor: { email: string; role: string } | null;
  target: { kind: string; label: string };
};
type Verification = {
  id: string;
  isAuthentic: boolean;
  verifiedAt: string;
  document: { referenceNo: string; type: string } | null;
};
type ResidentSummary = { accountCount: number; profileChangeCount: number };
type AdminSection = "overview" | "staff" | "settings" | "activity" | "residents";
type AdminData = {
  staff?: Staff[];
  settings?: Settings;
  audit?: Audit[];
  verifications?: Verification[];
  adminActionCount?: number;
  residentSummary?: ResidentSummary;
};
type AdminEndpointResponse =
  | { staff: Staff[] }
  | Settings
  | { audit: Audit[]; verifications: Verification[]; adminActionCount: number }
  | ResidentSummary;

async function fetchAdminData(section: AdminSection, signal?: AbortSignal): Promise<AdminData> {
  const endpoints = section === "overview"
    ? ["staff", "settings", "audit", "residentSummary"] as const
    : section === "staff" ? ["staff"] as const
      : section === "settings" ? ["settings"] as const
        : section === "activity" ? ["audit"] as const
          : [] as const;
  const responses = await Promise.all(endpoints.map((endpoint) =>
    fetch(endpoint === "residentSummary" ? "/api/v1/admin/residents/summary" : `/api/v1/admin/${endpoint}`, { cache: "no-store", signal }),
  ));
  const results = await Promise.all(responses.map(async (response) => {
    if (!response.ok) throw new Error("The administration data could not be loaded.");
    return readJsonResponse<AdminEndpointResponse>(response, "The administration data could not be loaded.");
  }));
  const data: AdminData = {};
  for (const [index, endpoint] of endpoints.entries()) {
    const result = results[index];
    if (endpoint === "staff") {
      if ("staff" in result) data.staff = result.staff;
    } else if (endpoint === "settings") {
      if ("certificateValidityDays" in result) data.settings = result;
    } else if (endpoint === "audit" && "audit" in result) {
      data.audit = result.audit;
      data.verifications = result.verifications;
      data.adminActionCount = result.adminActionCount;
    } else if (endpoint === "residentSummary" && "accountCount" in result) {
      data.residentSummary = result;
    }
  }
  return data;
}

const emptySettings: Settings = {
  name: "", municipality: "", province: "", captainName: "", officeAddress: "", contactNumber: "",
  certificateValidityDays: 365, sealObjectKey: null, signatureObjectKey: null,
};
const label = "mb-1.5 block text-[11px] font-semibold text-[#536157]";
const auditActionLabels: Record<string, string> = {
  USER_LOGIN: "User signed in",
  RESIDENT_REGISTERED: "Resident account registered",
  DOCUMENT_REQUEST_SUBMITTED: "Document request submitted",
  REQUEST_REVIEW_STARTED: "Request review started",
  REQUEST_REJECTED: "Document request declined",
  DOCUMENT_ISSUED: "Document issued",
  STAFF_PROFILE_UPDATED: "Staff profile updated",
  STAFF_ACCOUNT_CREATED: "Staff account created",
  STAFF_ACCOUNT_ENABLED: "Staff account enabled",
  STAFF_ACCOUNT_DISABLED: "Staff account disabled",
  BARANGAY_SETTINGS_UPDATED: "Barangay certificate settings updated",
  RESIDENT_PROFILE_UPDATED: "Resident profile updated",
  RESIDENT_PROFILE_VIEWED: "Resident profile viewed",
};
const auditFieldLabels: Record<string, string> = {
  fullName: "name",
  dateOfBirth: "date of birth",
  address: "address",
  phone: "phone number",
  civilStatus: "civil status",
  gender: "gender",
  jobTitle: "job title",
  name: "barangay name",
  municipality: "municipality",
  province: "province",
  captainName: "captain name",
  officeAddress: "office address",
  contactNumber: "contact number",
  certificateValidityDays: "certificate validity",
  sealObjectKey: "official seal",
  signatureObjectKey: "official signature",
};

function auditDetailText(details: AuditDetails | null) {
  if (!details) return "";
  const parts: string[] = [];
  if (details.changedFields) {
    const fields = details.changedFields.map((field) => auditFieldLabels[field] ?? field);
    parts.push(fields.length ? `Fields changed: ${fields.join(", ")}` : "No field values changed");
  }
  if (details.accountRole) parts.push(`Account role: ${details.accountRole.toLowerCase()}`);
  if (details.previousStatus || details.newStatus) {
    const previous = details.previousStatus?.toLowerCase().replaceAll("_", " ");
    const next = details.newStatus?.toLowerCase().replaceAll("_", " ");
    parts.push(`Status: ${previous ? `${previous} → ` : ""}${next ?? previous}`);
  }
  if (details.documentType) {
    parts.push(`Document type: ${details.documentType.toLowerCase().replaceAll("_", " ")}`);
  }
  if (details.validUntil) {
    parts.push(`Valid until: ${new Date(details.validUntil).toLocaleDateString("en-PH")}`);
  }
  if (details.sectionsViewed?.length) {
    parts.push(`Sections viewed: ${details.sectionsViewed.map((section) => section.replaceAll(/([A-Z])/g, " $1").toLowerCase()).join(", ")}`);
  }
  return parts.join(" · ");
}

export function AdminConsole({
  email,
  section = "overview",
}: {
  email: string;
  section?: "overview" | "staff" | "settings" | "activity" | "residents";
}) {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [settings, setSettings] = useState<Settings>(emptySettings);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [adminActionCount, setAdminActionCount] = useState(0);
  const [residentSummary, setResidentSummary] = useState<ResidentSummary>({ accountCount: 0, profileChangeCount: 0 });
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<"seal" | "signature" | null>(null);
  const [togglingStaffId, setTogglingStaffId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await fetchAdminData(section);
      if (data.staff) setStaff(data.staff);
      if (data.settings) setSettings(data.settings);
      if (data.audit) setAudit(data.audit);
      if (data.verifications) setVerifications(data.verifications);
      if (data.adminActionCount !== undefined) setAdminActionCount(data.adminActionCount);
      if (data.residentSummary) setResidentSummary(data.residentSummary);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The administration data could not be loaded.");
    } finally { setLoading(false); }
  }, [section]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchAdminData(section, controller.signal)
      .then((data) => {
        if (data.staff) setStaff(data.staff);
        if (data.settings) setSettings(data.settings);
        if (data.audit) setAudit(data.audit);
        if (data.verifications) setVerifications(data.verifications);
        if (data.adminActionCount !== undefined) setAdminActionCount(data.adminActionCount);
        if (data.residentSummary) setResidentSummary(data.residentSummary);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "The administration data could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [section]);

  async function createStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/admin/staff", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: staffEmail, password: staffPassword }),
      });
      const result = await readJsonResponse<{ error?: string }>(response, "The staff account could not be created.");
      if (!response.ok) throw new Error(result.error ?? "The staff account could not be created.");
      setStaffEmail("");
      setStaffPassword("");
      setNotice("Staff account created. Share the temporary password securely with the new staff member.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The staff account could not be created.");
    } finally { setBusy(false); }
  }

  async function toggleStaff(member: Staff) {
    if (togglingStaffId) return;
    setTogglingStaffId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/v1/admin/staff/${member.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      const result = await readJsonResponse<{ error?: string }>(response, "The account status could not be changed.");
      if (!response.ok) throw new Error(result.error ?? "The account status could not be changed.");
      setNotice(`Staff account ${member.isActive ? "disabled" : "enabled"}.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The account status could not be changed.");
    } finally {
      setTogglingStaffId(null);
    }
  }

  async function uploadAsset(type: "seal" | "signature", file?: File) {
    if (!file || uploadingAsset) return;
    setUploadingAsset(type);
    setError("");
    setNotice("");
    try {
      const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
      if (file.type !== "image/png" || !pngSignature.every((byte, index) => signature[index] === byte)) {
        throw new Error("Choose a valid PNG image. Renaming a JPG or another file to .png is not enough.");
      }
      if (file.size > 2 * 1024 * 1024) {
        throw new Error("The PNG image must be 2 MB or smaller.");
      }
      const sign = await fetch("/api/v1/admin/settings/assets", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, mimeType: file.type, sizeBytes: file.size }),
      });
      const signingResult = await readJsonResponse<{ error?: string; uploadUrl: string; objectKey: string }>(sign, "The upload could not be started.");
      if (!sign.ok) throw new Error(signingResult.error ?? "The upload could not be started.");
      const upload = await fetch(signingResult.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!upload.ok) throw new Error("The image could not be uploaded to secure storage.");
      setSettings((current) => ({ ...current, [type === "seal" ? "sealObjectKey" : "signatureObjectKey"]: signingResult.objectKey }));
      setNotice(`${type === "seal" ? "Seal" : "Signature"} image uploaded. Save the certificate settings to apply it.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The image could not be uploaded.");
    } finally {
      setUploadingAsset(null);
    }
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/admin/settings", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
      });
      const result = await readJsonResponse<Settings & { error?: string }>(response, "Settings could not be saved.");
      if (!response.ok) throw new Error(result.error ?? "Settings could not be saved.");
      setSettings(result);
      setNotice("Barangay and certificate settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Settings could not be saved.");
    } finally { setBusy(false); }
  }

  const update = (key: keyof Settings, value: string | number) => setSettings((current) => ({ ...current, [key]: value }));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">ADMIN WORKSPACE</p><h1 className="mt-2 text-[30px] font-semibold tracking-[-.04em] sm:text-[34px]">{section === "overview" ? "Administration" : section === "staff" ? "Staff accounts" : section === "settings" ? "Barangay setup" : section === "residents" ? "Resident profiles" : "Activity log"}</h1><p className="mt-1.5 text-[13px] text-[#7d8981]">{section === "overview" ? "Manage staff access, resident profiles, and activity." : section === "staff" ? "Create and manage staff access." : section === "settings" ? "Manage official details used on issued certificates." : section === "residents" ? "Find resident accounts and review their full profiles." : "Review administrative actions and document verification activity."}</p></div>
        <button aria-busy={loading} className="button-secondary" disabled={loading} onClick={() => { setError(""); setLoading(true); void load(); }} type="button"><RefreshCw className={loading ? "animate-spin" : ""} size={14} /> Refresh data</button>
      </div>
      {section === "overview" && <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#e5ebe4] bg-[#f1f5f0] px-4 py-3">
        <LockKeyhole className="mt-0.5 shrink-0 text-[#63836e]" size={15} />
        <p className="text-[11px] leading-5 text-[#66766b]"><span className="font-semibold">Signed in as {email}.</span> Administrative actions and document verification scans are recorded for review.</p>
      </div>}
      {error && <p aria-live="polite" className="mt-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[12px] text-[#a14d3d]">{error}</p>}
      {notice && <p aria-live="polite" className="mt-4 flex items-center gap-2 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-4 py-3 text-[12px] text-[#3d754e]"><Check size={14} />{notice}</p>}

      {section === "overview" && <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Accounts created", value: residentSummary.accountCount, icon: Users },
          { label: "Resident profile changes", value: residentSummary.profileChangeCount, icon: UserCheck },
          { label: "Staff accounts", value: staff.length, icon: Users },
          { label: "Verification scans", value: verifications.length, icon: ShieldCheck },
          { label: "Logged admin actions", value: adminActionCount, icon: Activity },
        ].map(({ label: title, value, icon: Icon }) => <div className="card flex items-center gap-3 p-4" key={title}><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><Icon size={16} /></span><div><p className="text-[10px] text-[#87928a]">{title}</p><p className="mt-0.5 text-[21px] font-semibold text-[#304238]">{loading ? "—" : value}</p></div></div>)}
      </div>}

      {section === "overview" && <section className="mt-6">
        <div className="mb-3"><p className="eyebrow">QUICK ACCESS</p><h2 className="mt-1 text-[18px] font-semibold tracking-tight text-[#2c4034]">Manage your workspace</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { href: "/staff", title: "Request queue", detail: "Review applications and issue documents", icon: ShieldCheck },
            { href: "/admin/residents", title: "Resident profiles", detail: "Search and review resident information", icon: Users },
            { href: "/admin/staff", title: "Staff accounts", detail: "Manage access to the staff workspace", icon: Users },
            { href: "/admin/settings", title: "Barangay setup", detail: "Update official certificate details", icon: FileCog },
            { href: "/admin/activity", title: "Activity log", detail: "Review administrative and verification events", icon: Activity },
          ].map(({ href, title, detail, icon: Icon }) => <Link className={`card group flex min-h-[92px] items-start gap-3 p-4 transition hover:-translate-y-0.5 hover:border-[#cbdacb] hover:shadow-md ${href === "/staff" ? "border-[#d4e2d5] bg-[#f7faf6]" : ""}`} href={href} key={href}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf4ed] text-[#5e8269]"><Icon size={18} /></span>
            <span><span className="block text-[12px] font-semibold text-[#36483c]">{href === "/staff" ? "Review requests" : title}</span><span className="mt-1 block text-[10px] leading-4 text-[#87938a]">{detail}</span></span>
          </Link>)}
        </div>
      </section>}

      {section === "settings" && <div className="mt-6 max-w-[900px]">
        <section className="card p-5" id="settings">
          <div className="mb-5 flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><FileCog size={17} /></span><div><p className="eyebrow">CERTIFICATE IDENTITY</p><h2 className="mt-1 text-[16px] font-semibold">Official barangay details</h2></div></div>
          {loading ? <p className="py-8 text-[11px] text-[#909b94]"><LoaderCircle className="mr-2 inline animate-spin" size={14} />Loading settings…</p> : <form className="space-y-3.5" onSubmit={saveSettings}>
            <label className={label}>Barangay name<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("name", event.target.value)} required value={settings.name} /></label>
            <div className="grid grid-cols-2 gap-3"><label className={label}>Municipality / city<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("municipality", event.target.value)} required value={settings.municipality} /></label><label className={label}>Province<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("province", event.target.value)} required value={settings.province} /></label></div>
            <label className={label}>Punong Barangay<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("captainName", event.target.value)} value={settings.captainName ?? ""} /></label>
            <label className={label}>Office address<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("officeAddress", event.target.value)} value={settings.officeAddress ?? ""} /></label>
            <div className="grid grid-cols-2 gap-3"><label className={label}>Contact number<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("contactNumber", event.target.value)} value={settings.contactNumber ?? ""} /></label><label className={label}>Certificate validity (days)<input className="field mt-1.5 min-h-[38px] text-[11px]" max={3650} min={1} onChange={(event) => update("certificateValidityDays", Number(event.target.value))} required type="number" value={settings.certificateValidityDays} /></label></div>
            <div className="grid grid-cols-2 gap-3">
              {(["seal", "signature"] as const).map((type) => <label className="flex min-h-[70px] cursor-pointer flex-col justify-center rounded-lg border border-dashed border-[#d9e2da] px-3 py-2.5 hover:border-[#9eb8a3] focus-within:border-[#145b43] focus-within:ring-2 focus-within:ring-[#dce9df]" key={type}><span className="text-[10px] font-semibold text-[#536157]">Official {type} <span className="font-normal text-[#9aa49d]">· PNG, max 2 MB</span></span><span className="mt-1 truncate text-[9px] text-[#91a098]">{uploadingAsset === type ? "Uploading…" : settings[type === "seal" ? "sealObjectKey" : "signatureObjectKey"] ? "Image uploaded ✓" : "No image added"}</span><input accept="image/png" aria-label={`Upload official ${type}`} className="sr-only" disabled={uploadingAsset !== null} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void uploadAsset(type, file); }} type="file" /></label>)}
            </div>
            <div className="flex justify-end border-t border-[#edf0ed] pt-3"><button aria-busy={busy || uploadingAsset !== null} className="button-primary min-h-[37px] text-[11px]" disabled={busy || uploadingAsset !== null} type="submit">{busy || uploadingAsset ? <LoaderCircle className="animate-spin" size={14} /> : <Check size={14} />} Save certificate settings</button></div>
          </form>}
        </section>
      </div>}

      {section === "staff" && <div className="mt-6 max-w-[900px]">
          <section className="card p-5" id="staff">
            <div className="mb-4 flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><Users size={17} /></span><div><p className="eyebrow">ACCESS CONTROL</p><h2 className="mt-1 text-[16px] font-semibold">Staff accounts</h2></div></div>
            <Link className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#dfe8df] bg-white p-3 transition-colors hover:border-[#b8cdbb] hover:bg-[#fbfcfa]" href="/admin/administrator-account">
              <span className="flex min-w-0 items-start gap-2.5">
                <ShieldCheck className="mt-0.5 shrink-0 text-[#658772]" size={16} />
                <span><span className="block text-[11px] font-semibold text-[#46584b]">Administrator account setup</span><span className="mt-0.5 block text-[10px] leading-4 text-[#849087]">Read about secure provisioning for administrator access.</span></span>
              </span>
              <span aria-hidden="true" className="shrink-0 text-[10px] font-semibold text-[#557760]">View</span>
            </Link>
            <form className="space-y-2.5 rounded-lg bg-[#f8faf7] p-3" onSubmit={createStaff}>
              <p className="text-[10px] font-semibold text-[#69766d]">Add a staff member</p>
              <input autoComplete="off" className="field min-h-[37px] text-[11px]" onChange={(event) => setStaffEmail(event.target.value)} placeholder="Staff email address" required type="email" value={staffEmail} />
              <div className="flex gap-2"><input autoComplete="new-password" className="field min-h-[37px] min-w-0 text-[11px]" minLength={12} onChange={(event) => setStaffPassword(event.target.value)} placeholder="Temporary password (12+ chars)" required type="password" value={staffPassword} /><button aria-busy={busy} className="button-primary min-h-[37px] shrink-0 px-3 text-[10px]" disabled={busy} type="submit">{busy ? <LoaderCircle className="animate-spin" size={13} /> : <Plus size={13} />} Create</button></div>
            </form>
            <div className="mt-3 divide-y divide-[#edf0ed]">
              {staff.length === 0 && !loading ? <p className="py-5 text-center text-[10px] text-[#9aa49d]">No staff accounts yet.</p> : staff.map((member) => <div className="flex items-center justify-between gap-2 py-3" key={member.id}><span className="min-w-0"><span className="block truncate text-[11px] font-semibold text-[#4b5a50]">{member.email}</span><span className={`mt-1 inline-flex items-center gap-1 text-[9px] ${member.isActive ? "text-[#598064]" : "text-[#a46b5c]"}`}><span className={`h-1.5 w-1.5 rounded-full ${member.isActive ? "bg-[#64a477]" : "bg-[#ca8272]"}`} />{member.isActive ? "Active" : "Disabled"}</span></span><button aria-busy={togglingStaffId === member.id} className={`${member.isActive ? "button-danger" : "button-secondary"} min-h-[30px] px-2.5 text-[9px]`} disabled={togglingStaffId !== null || loading} onClick={() => void toggleStaff(member)} type="button">{togglingStaffId === member.id ? <LoaderCircle className="animate-spin" size={12} /> : member.isActive ? <><UserRoundX size={12} /> Disable</> : <><UserCheck size={12} /> Enable</>}</button></div>)}
            </div>
            <p className="mt-2 text-[9px] leading-4 text-[#9aa49d]">Share initial passwords through a secure channel and ask staff to update them.</p>
          </section>
      </div>}

      {section === "activity" && <div className="mt-6 max-w-[900px]">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#edf0ed] p-4"><div><p className="eyebrow">SECURITY & COMPLIANCE</p><h2 className="mt-1 text-[15px] font-semibold">Recent activity</h2><p className="mt-1 text-[10px] text-[#87928a]">Actor, affected record, status changes, and non-sensitive details. Older events may have fewer details.</p></div><CircleAlert className="text-[#83978a]" size={16} /></div>
            <div className="max-h-[65vh] divide-y divide-[#f0f2ef] overflow-y-auto">
              {[...audit.map((item) => ({
                id: `audit-${item.id}`,
                label: auditActionLabels[item.action] ?? item.action.replaceAll("_", " ").toLowerCase(),
                actor: item.actor ? `${item.actor.email} · ${item.actor.role.toLowerCase()}` : "System",
                detail: `${item.target.kind.replaceAll("_", " ").toLowerCase()}: ${item.target.label}`,
                extra: auditDetailText(item.details),
                date: item.createdAt,
                valid: true,
              })),
                ...verifications.map((item) => ({
                  id: `verification-${item.id}`,
                  label: "Document verification scan",
                  actor: "Public QR verification",
                  detail: `Result: ${item.isAuthentic ? "authentic document" : "invalid or unrecognized document"}${item.document ? ` · ${item.document.type.toLowerCase().replaceAll("_", " ")} ${item.document.referenceNo}` : ""}`,
                  extra: "",
                  date: item.verifiedAt,
                  valid: item.isAuthentic,
                }))]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 40)
                .map((item) => <div className="flex items-start gap-2.5 px-4 py-3" key={item.id}><span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${item.valid ? "bg-[#70a47e]" : "bg-[#d18370]"}`} /><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-[#536157]">{item.label}</span><span className="mt-1 block break-words text-[9px] text-[#77847b]">{item.actor}</span><span className="mt-0.5 block break-words text-[9px] text-[#939d96]">{item.detail}</span>{item.extra && <span className="mt-0.5 block break-words text-[9px] text-[#64746a]">{item.extra}</span>}</span><time className="shrink-0 text-right text-[9px] text-[#77847b]" dateTime={item.date} title={new Date(item.date).toLocaleString("en-PH", { dateStyle: "full", timeStyle: "medium" })}>{new Date(item.date).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</time></div>)}
              {!loading && !audit.length && !verifications.length && <p className="px-4 py-8 text-center text-[10px] text-[#9aa49d]">No recorded activity yet.</p>}
            </div>
          </section>
      </div>}

      {section === "residents" && <div className="mt-6"><AdminResidentsList /></div>}
    </>
  );
}
