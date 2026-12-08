"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Activity, ArrowUpRight, Check, CircleAlert, Clock3, FileCog, Files, LoaderCircle, LockKeyhole, Plus, RefreshCw, ShieldCheck, UserCheck, UserRoundX, Users, UserRound, ChartNoAxesColumnIncreasing } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { AdminResidentsList } from "@/components/admin-residents";
import styles from "./dashboard.module.css";
async function fetchAdminData(section, signal) {
    const endpoints = section === "overview"
        ? ["staff", "settings", "audit", "residentSummary"]
        : section === "staff" ? ["staff"]
            : section === "settings" ? ["settings"]
                : section === "activity" ? ["audit"]
                    : [];
    const responses = await Promise.all(endpoints.map((endpoint) => fetch(endpoint === "residentSummary" ? "/api/v1/admin/residents/summary" : `/api/v1/admin/${endpoint}`, { cache: "no-store", signal })));
    const results = await Promise.all(responses.map(async (response, index) => {
        const endpoint = endpoints[index];
        const result = await readJsonResponse(response, `The ${endpoint} administration endpoint returned an invalid response.`);
        if (!response.ok) {
            throw new Error(`Could not load ${endpoint} data: ${result.error ?? `HTTP ${response.status}.`}`);
        }
        return result;
    }));
    const data = {};
    for (const [index, endpoint] of endpoints.entries()) {
        const result = results[index];
        if (endpoint === "staff") {
            if ("staff" in result)
                data.staff = result.staff;
        }
        else if (endpoint === "settings") {
            if ("certificateValidityDays" in result)
                data.settings = result;
        }
        else if (endpoint === "audit" && "audit" in result) {
            data.audit = result.audit;
            data.verifications = result.verifications;
        }
        else if (endpoint === "residentSummary" && "accountCount" in result) {
            data.residentSummary = result;
        }
    }
    return data;
}
const emptySettings = {
    name: "", municipality: "", province: "", captainName: "", officeAddress: "", contactNumber: "",
    certificateValidityDays: 365, sealObjectKey: null, signatureObjectKey: null,
};
const label = "mb-1.5 block text-[11px] font-semibold text-[#536157]";
const auditActionLabels = {
    USER_LOGIN: "User signed in",
    RESIDENT_REGISTERED: "Resident account registered",
    RESIDENT_ACCOUNT_APPROVED: "Resident account approved",
    RESIDENT_ACCOUNT_DECLINED: "Resident account declined",
    DOCUMENT_REQUEST_SUBMITTED: "Document request submitted",
    REQUEST_REVIEW_STARTED: "Request review started",
    REQUEST_REJECTED: "Document request declined",
    DOCUMENT_ISSUED: "Document issued",
    STAFF_PROFILE_UPDATED: "Staff profile updated",
    STAFF_ACCOUNT_CREATED: "Staff account created",
    ADMIN_ACCOUNT_CREATED: "Administrator account created",
    STAFF_ACCOUNT_ENABLED: "Staff account enabled",
    STAFF_ACCOUNT_DISABLED: "Staff account disabled",
    BARANGAY_SETTINGS_UPDATED: "Barangay certificate settings updated",
    RESIDENT_PROFILE_UPDATED: "Resident profile updated",
    RESIDENT_PROFILE_VIEWED: "Resident profile viewed",
};
const auditFieldLabels = {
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
const requestStatusMeta = [
    { key: "PENDING", label: "Pending", tone: "amber", color: "#eab308" },
    { key: "IN_REVIEW", label: "In review", tone: "indigo", color: "#6366f1" },
    { key: "APPROVED", label: "Approved", tone: "teal", color: "#0891b2" },
    { key: "ISSUED", label: "Issued", tone: "green", color: "#15936b" },
    { key: "REJECTED", label: "Declined", tone: "rose", color: "#e11d48" },
];
const documentTypeLabels = {
    BARANGAY_CLEARANCE: "Barangay clearance",
    CERTIFICATE_OF_RESIDENCY: "Certificate of residency",
    BARANGAY_ID: "Barangay ID",
    CERTIFICATE_OF_INDIGENCY: "Certificate of indigency",
};
function auditDetailText(details) {
    if (!details)
        return "";
    const parts = [];
    if (details.changedFields) {
        const fields = details.changedFields.map((field) => auditFieldLabels[field] ?? field);
        parts.push(fields.length ? `Fields changed: ${fields.join(", ")}` : "No field values changed");
    }
    if (details.accountRole)
        parts.push(`Account role: ${details.accountRole.toLowerCase()}`);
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
export function AdminConsole({ email, section = "overview", }) {
    const [staff, setStaff] = useState([]);
    const [settings, setSettings] = useState(emptySettings);
    const [audit, setAudit] = useState([]);
    const [verifications, setVerifications] = useState([]);
    const [residentSummary, setResidentSummary] = useState({
        accountCount: 0,
        pendingApprovalCount: 0,
        profileChangeCount: 0,
        residentsBySitio: [],
        requestCounts: {},
        requestTypeCounts: {},
        requestTrends: [],
        certificatesIssuedThisMonth: 0,
    });
    const [staffEmail, setStaffEmail] = useState("");
    const [staffPassword, setStaffPassword] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [uploadingAsset, setUploadingAsset] = useState(null);
    const [togglingStaffId, setTogglingStaffId] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const reduceMotion = useReducedMotion();
    const load = useCallback(async () => {
        try {
            const data = await fetchAdminData(section);
            if (data.staff)
                setStaff(data.staff);
            if (data.settings)
                setSettings(data.settings);
            if (data.audit)
                setAudit(data.audit);
            if (data.verifications)
                setVerifications(data.verifications);
            if (data.residentSummary)
                setResidentSummary(data.residentSummary);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The administration data could not be loaded.");
        }
        finally {
            setLoading(false);
        }
    }, [section]);
    useEffect(() => {
        const controller = new AbortController();
        void fetchAdminData(section, controller.signal)
            .then((data) => {
            if (data.staff)
                setStaff(data.staff);
            if (data.settings)
                setSettings(data.settings);
            if (data.audit)
                setAudit(data.audit);
            if (data.verifications)
                setVerifications(data.verifications);
            if (data.residentSummary)
                setResidentSummary(data.residentSummary);
        })
            .catch((reason) => {
            if (!controller.signal.aborted)
                setError(reason instanceof Error ? reason.message : "The administration data could not be loaded.");
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [section]);
    async function createStaff(event) {
        event.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/v1/admin/staff", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: staffEmail, password: staffPassword }),
            });
            const result = await readJsonResponse(response, "The staff account could not be created.");
            if (!response.ok)
                throw new Error(result.error ?? "The staff account could not be created.");
            setStaffEmail("");
            setStaffPassword("");
            setNotice("Staff account created. Share the temporary password securely with the new staff member.");
            await load();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The staff account could not be created.");
        }
        finally {
            setBusy(false);
        }
    }
    async function toggleStaff(member) {
        if (togglingStaffId)
            return;
        setTogglingStaffId(member.id);
        setError("");
        try {
            const response = await fetch(`/api/v1/admin/staff/${member.id}`, {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: !member.isActive }),
            });
            const result = await readJsonResponse(response, "The account status could not be changed.");
            if (!response.ok)
                throw new Error(result.error ?? "The account status could not be changed.");
            setNotice(`Staff account ${member.isActive ? "disabled" : "enabled"}.`);
            await load();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The account status could not be changed.");
        }
        finally {
            setTogglingStaffId(null);
        }
    }
    async function uploadAsset(type, file) {
        if (!file || uploadingAsset)
            return;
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
            const signingResult = await readJsonResponse(sign, "The upload could not be started.");
            if (!sign.ok)
                throw new Error(signingResult.error ?? "The upload could not be started.");
            const upload = await fetch(signingResult.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
            if (!upload.ok)
                throw new Error("The image could not be uploaded to secure storage.");
            setSettings((current) => ({ ...current, [type === "seal" ? "sealObjectKey" : "signatureObjectKey"]: signingResult.objectKey }));
            setNotice(`${type === "seal" ? "Seal" : "Signature"} image uploaded. Save the certificate settings to apply it.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The image could not be uploaded.");
        }
        finally {
            setUploadingAsset(null);
        }
    }
    async function saveSettings(event) {
        event.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/v1/admin/settings", {
                method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
            });
            const result = await readJsonResponse(response, "Settings could not be saved.");
            if (!response.ok)
                throw new Error(result.error ?? "Settings could not be saved.");
            setSettings(result);
            setNotice("Barangay and certificate settings saved.");
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "Settings could not be saved.");
        }
        finally {
            setBusy(false);
        }
    }
    const update = (key, value) => setSettings((current) => ({ ...current, [key]: value }));
    return (<div className={styles.dashboard}>
      <div className={styles.pageHeader}>
        <div className={styles.headingText}>
          <p className={styles.kicker}>ADMIN WORKSPACE</p>
          <h1 className={styles.title}>{section === "overview" ? "Administration" : section === "staff" ? "Staff accounts" : section === "settings" ? "Barangay setup" : section === "residents" ? "Resident profiles" : "Activity log"}</h1>
          <p className={styles.description}>{section === "overview" ? "A clear view of resident services, approvals, and barangay activity." : section === "staff" ? "Create and manage access to the staff workspace." : section === "settings" ? "Manage official details used on issued certificates." : section === "residents" ? "Find resident accounts and review their profiles." : "Review administrative actions and document verification activity."}</p>
        </div>
        <button aria-busy={loading} className="button-secondary" disabled={loading} onClick={() => { setError(""); setLoading(true); void load(); }} type="button"><RefreshCw className={loading ? "animate-spin" : ""} size={14}/> Refresh data</button>
      </div>
      {error && <p aria-live="polite" className="mt-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[12px] text-[#a14d3d]">{error}</p>}
      {notice && <p aria-live="polite" className="mt-4 flex items-center gap-2 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-4 py-3 text-[12px] text-[#3d754e]"><Check size={14}/>{notice}</p>}

      {section === "overview" && <AdminOverview
        email={email}
        loading={loading}
        reduceMotion={reduceMotion}
        residentSummary={residentSummary}
        staff={staff}
        audit={audit}
        verifications={verifications}
      />}

      {section === "settings" && <div className="mt-6 max-w-[900px]">
        <section className="card p-5" id="settings">
          <div className="mb-5 flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><FileCog size={17}/></span><div><p className="eyebrow">CERTIFICATE IDENTITY</p><h2 className="mt-1 text-[16px] font-semibold">Official barangay details</h2></div></div>
          {loading ? <p className="py-8 text-[11px] text-[#909b94]"><LoaderCircle className="mr-2 inline animate-spin" size={14}/>Loading settings…</p> : <form className="space-y-3.5" onSubmit={saveSettings}>
            <label className={label}>Barangay name<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("name", event.target.value)} required value={settings.name}/></label>
            <div className="grid grid-cols-2 gap-3"><label className={label}>Municipality / city<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("municipality", event.target.value)} required value={settings.municipality}/></label><label className={label}>Province<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("province", event.target.value)} required value={settings.province}/></label></div>
            <label className={label}>Punong Barangay<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("captainName", event.target.value)} value={settings.captainName ?? ""}/></label>
            <label className={label}>Office address<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("officeAddress", event.target.value)} value={settings.officeAddress ?? ""}/></label>
            <div className="grid grid-cols-2 gap-3"><label className={label}>Contact number<input className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => update("contactNumber", event.target.value)} value={settings.contactNumber ?? ""}/></label><label className={label}>Certificate validity (days)<input className="field mt-1.5 min-h-[38px] text-[11px]" max={3650} min={1} onChange={(event) => update("certificateValidityDays", Number(event.target.value))} required type="number" value={settings.certificateValidityDays}/></label></div>
            <div className="grid grid-cols-2 gap-3">
              {["seal", "signature"].map((type) => <label className="flex min-h-[70px] cursor-pointer flex-col justify-center rounded-lg border border-dashed border-[#d9e2da] px-3 py-2.5 hover:border-[#9eb8a3] focus-within:border-[#145b43] focus-within:ring-2 focus-within:ring-[#dce9df]" key={type}><span className="text-[10px] font-semibold text-[#536157]">Official {type} <span className="font-normal text-[#9aa49d]">· PNG, max 2 MB</span></span><span className="mt-1 truncate text-[9px] text-[#91a098]">{uploadingAsset === type ? "Uploading…" : settings[type === "seal" ? "sealObjectKey" : "signatureObjectKey"] ? "Image uploaded ✓" : "No image added"}</span><input accept="image/png" aria-label={`Upload official ${type}`} className="sr-only" disabled={uploadingAsset !== null} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void uploadAsset(type, file); }} type="file"/></label>)}
            </div>
            <div className="flex justify-end border-t border-[#edf0ed] pt-3"><button aria-busy={busy || uploadingAsset !== null} className="button-primary min-h-[37px] text-[11px]" disabled={busy || uploadingAsset !== null} type="submit">{busy || uploadingAsset ? <LoaderCircle className="animate-spin" size={14}/> : <Check size={14}/>} Save certificate settings</button></div>
          </form>}
        </section>
      </div>}

      {section === "staff" && <div className="mt-6 max-w-[900px]">
          <section className="card p-5" id="staff">
            <div className="mb-4 flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><Users size={17}/></span><div><p className="eyebrow">ACCESS CONTROL</p><h2 className="mt-1 text-[16px] font-semibold">Staff accounts</h2></div></div>
            <Link className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#dfe8df] bg-white p-3 transition-colors hover:border-[#b8cdbb] hover:bg-[#fbfcfa]" href="/admin/administrator-account">
              <span className="flex min-w-0 items-start gap-2.5">
                <ShieldCheck className="mt-0.5 shrink-0 text-[#658772]" size={16}/>
                <span><span className="block text-[11px] font-semibold text-[#46584b]">Administrator accounts</span><span className="mt-0.5 block text-[10px] leading-4 text-[#849087]">Create and track up to five administrator accounts.</span></span>
              </span>
              <span aria-hidden="true" className="shrink-0 text-[10px] font-semibold text-[#557760]">View</span>
            </Link>
            <form className="space-y-2.5 rounded-lg bg-[#f8faf7] p-3" onSubmit={createStaff}>
              <p className="text-[10px] font-semibold text-[#69766d]">Add a staff member</p>
              <input autoComplete="off" className="field min-h-[37px] text-[11px]" onChange={(event) => setStaffEmail(event.target.value)} placeholder="Staff email address" required type="email" value={staffEmail}/>
              <div className="flex gap-2"><input autoComplete="new-password" className="field min-h-[37px] min-w-0 text-[11px]" minLength={12} onChange={(event) => setStaffPassword(event.target.value)} placeholder="Temporary password (12+ chars)" required type="password" value={staffPassword}/><button aria-busy={busy} className="button-primary min-h-[37px] shrink-0 px-3 text-[10px]" disabled={busy} type="submit">{busy ? <LoaderCircle className="animate-spin" size={13}/> : <Plus size={13}/>} Create</button></div>
            </form>
            <div className="mt-3 divide-y divide-[#edf0ed]">
              {staff.length === 0 && !loading ? <p className="py-5 text-center text-[10px] text-[#9aa49d]">No staff accounts yet.</p> : staff.map((member) => <div className="flex items-center justify-between gap-2 py-3" key={member.id}><span className="min-w-0"><span className="block truncate text-[11px] font-semibold text-[#4b5a50]">{member.email}</span><span className={`mt-1 inline-flex items-center gap-1 text-[9px] ${member.isActive ? "text-[#598064]" : "text-[#a46b5c]"}`}><span className={`h-1.5 w-1.5 rounded-full ${member.isActive ? "bg-[#64a477]" : "bg-[#ca8272]"}`}/>{member.isActive ? "Active" : "Disabled"}</span></span><button aria-busy={togglingStaffId === member.id} className={`${member.isActive ? "button-danger" : "button-secondary"} min-h-[30px] px-2.5 text-[9px]`} disabled={togglingStaffId !== null || loading} onClick={() => void toggleStaff(member)} type="button">{togglingStaffId === member.id ? <LoaderCircle className="animate-spin" size={12}/> : member.isActive ? <><UserRoundX size={12}/> Disable</> : <><UserCheck size={12}/> Enable</>}</button></div>)}
            </div>
            <p className="mt-2 text-[9px] leading-4 text-[#9aa49d]">Share initial passwords through a secure channel and ask staff to update them.</p>
          </section>
      </div>}

      {section === "activity" && <div className="mt-6 max-w-[900px]">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#edf0ed] p-4"><div><p className="eyebrow">SECURITY & COMPLIANCE</p><h2 className="mt-1 text-[15px] font-semibold">Recent activity</h2><p className="mt-1 text-[10px] text-[#87928a]">Actor, affected record, status changes, and non-sensitive details. Older events may have fewer details.</p></div><CircleAlert className="text-[#83978a]" size={16}/></div>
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
                .map((item) => <div className="flex items-start gap-2.5 px-4 py-3" key={item.id}><span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${item.valid ? "bg-[#70a47e]" : "bg-[#d18370]"}`}/><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold text-[#536157]">{item.label}</span><span className="mt-1 block break-words text-[9px] text-[#77847b]">{item.actor}</span><span className="mt-0.5 block break-words text-[9px] text-[#939d96]">{item.detail}</span>{item.extra && <span className="mt-0.5 block break-words text-[9px] text-[#64746a]">{item.extra}</span>}</span><time className="shrink-0 text-right text-[9px] text-[#77847b]" dateTime={item.date} title={new Date(item.date).toLocaleString("en-PH", { dateStyle: "full", timeStyle: "medium" })}>{new Date(item.date).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</time></div>)}
              {!loading && !audit.length && !verifications.length && <p className="px-4 py-8 text-center text-[10px] text-[#9aa49d]">No recorded activity yet.</p>}
            </div>
          </section>
      </div>}

      {section === "residents" && <div className="mt-6"><AdminResidentsList /></div>}
    </div>);
}

function AdminOverview({ email, loading, reduceMotion, residentSummary, staff, audit, verifications }) {
    const requestCounts = residentSummary.requestCounts ?? {};
    const requestTypeCounts = residentSummary.requestTypeCounts ?? {};
    const requestTrends = residentSummary.requestTrends ?? [];
    const totalRequests = Object.values(requestCounts).reduce((total, count) => total + count, 0);
    const pendingRequests = (requestCounts.PENDING ?? 0) + (requestCounts.IN_REVIEW ?? 0);
    const statusSlices = requestStatusMeta.filter(({ key }) => (requestCounts[key] ?? 0) > 0);
    const donutStops = statusSlices.map(({ key, color }, index) => {
        const startCount = statusSlices.slice(0, index).reduce((total, status) => total + (requestCounts[status.key] ?? 0), 0);
        const start = (startCount / Math.max(totalRequests, 1)) * 100;
        const end = start + ((requestCounts[key] ?? 0) / Math.max(totalRequests, 1)) * 100;
        return `${color} ${start}% ${end}%`;
    });
    const donutBackground = donutStops.length
        ? `conic-gradient(${donutStops.join(", ")})`
        : "conic-gradient(#e2e8f0 0 100%)";
    const sitos = (residentSummary.residentsBySitio ?? []).slice(0, 6);
    const maxSitioCount = Math.max(1, ...sitos.map(({ count }) => count));
    const types = Object.entries(requestTypeCounts)
        .map(([type, count]) => ({ type, count, label: documentTypeLabels[type] ?? type }))
        .sort((left, right) => right.count - left.count);
    const maxTypeCount = Math.max(1, ...types.map(({ count }) => count));
    const maxMonthlyRequests = Math.max(1, ...requestTrends.map(({ count }) => count));
    const recentActivities = [
        ...audit.map((item) => ({
            id: `audit-${item.id}`,
            label: auditActionLabels[item.action] ?? item.action.replaceAll("_", " ").toLowerCase(),
            actor: item.actor?.role?.toLowerCase() ?? "system",
            date: item.createdAt,
        })),
        ...verifications.map((item) => ({
            id: `verification-${item.id}`,
            label: item.isAuthentic ? "Document verification completed" : "Unrecognized document scanned",
            actor: "public verification",
            date: item.verifiedAt,
        })),
    ].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, 5);
    const metrics = [
        { label: "Resident accounts", value: residentSummary.accountCount, note: "Registered resident profiles", icon: Users, tone: "green" },
        { label: "Active staff", value: staff.filter((member) => member.isActive).length, note: "Enabled staff accounts", icon: UserCheck, tone: "teal" },
        { label: "Awaiting approval", value: residentSummary.pendingApprovalCount, note: "Resident accounts to review", icon: UserCheck, tone: "amber" },
        { label: "Requests to process", value: pendingRequests, note: "Pending or in review", icon: Clock3, tone: "indigo" },
        { label: "Certificates issued", value: residentSummary.certificatesIssuedThisMonth, note: "Issued this month", icon: Files, tone: "teal" },
    ];
    const quickLinks = [
        { href: "/admin/residents", title: "Resident profiles", caption: "Search and review accounts", icon: UserRound },
        { href: "/staff", title: "Request queue", caption: "Review and issue documents", icon: ShieldCheck },
        { href: "/admin/staff", title: "Staff accounts", caption: `${staff.filter((member) => member.isActive).length} active staff`, icon: Users },
        { href: "/admin/settings", title: "Barangay setup", caption: "Official certificate details", icon: FileCog },
    ];
    const stagger = {
        hidden: {},
        visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.055 } },
    };
    const entrance = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.24, ease: "easeOut" } },
    };

    return (<section className={styles.adminOverview}>
      <div className={styles.dashboardBanner}>
        <LockKeyhole aria-hidden="true" size={15}/>
        <span><strong>Signed in as {email}.</strong> Administrative activity and document verification scans are recorded for review.</span>
      </div>
      <motion.div animate="visible" className={styles.metricGrid} initial="hidden" variants={stagger}>
        {metrics.map(({ label, value, note, icon: Icon, tone }) => <motion.article className={styles.metricCard} key={label} variants={entrance}>
          <div>
            <p className={styles.metricLabel}>{label}</p>
            <p className={styles.metricValue}>{loading ? "—" : value.toLocaleString("en-PH")}</p>
            <p className={styles.metricNote}>{note}</p>
          </div>
          <span className={styles.metricIcon} data-tone={tone}><Icon aria-hidden="true" size={17}/></span>
        </motion.article>)}
      </motion.div>

      <div className={styles.overviewGrid}>
        <div className={styles.analysisStack}>
          <section aria-labelledby="resident-distribution-title" className={styles.panel}>
            <header className={styles.panelHeader}>
              <div><p className={styles.kicker}>RESIDENT DIRECTORY</p><h2 className={styles.panelTitle} id="resident-distribution-title">Residents by purok / sitio</h2><p className={styles.panelHint}>Counts are grouped using the resident profile’s sitio field.</p></div>
              <ChartNoAxesColumnIncreasing aria-hidden="true" color="#64748b" size={18}/>
            </header>
            {loading ? <div aria-label="Loading resident distribution" className={styles.panelBody}><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/></div>
                : sitos.length ? <div className={`${styles.panelBody} ${styles.chartList}`}>
                  {sitos.map(({ sitio, count }) => <div className={styles.barRow} key={sitio}>
                    <span className={styles.barLabel} title={sitio}>{sitio}</span>
                    <span aria-label={`${count} residents`} className={styles.barTrack}><span className={styles.barFill} style={{ width: `${(count / maxSitioCount) * 100}%` }}/></span>
                    <span className={styles.barValue}>{count}</span>
                  </div>)}
                </div> : <div className={styles.emptyState}><p className={styles.emptyTitle}>No resident profiles yet</p><p className={styles.emptyDescription}>Purok and sitio totals will appear as residents register.</p></div>}
          </section>

          <section aria-labelledby="request-types-title" className={styles.panel}>
            <header className={styles.panelHeader}>
              <div><p className={styles.kicker}>SERVICE DEMAND</p><h2 className={styles.panelTitle} id="request-types-title">Requests by document type</h2><p className={styles.panelHint}>Totals reflect document requests currently recorded in the system.</p></div>
              <Files aria-hidden="true" color="#64748b" size={18}/>
            </header>
            {loading ? <div aria-label="Loading request types" className={styles.panelBody}><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/></div>
                : types.length ? <div className={`${styles.panelBody} ${styles.chartList}`}>
                  {types.map(({ type, count, label }) => <div className={styles.barRow} key={type}>
                    <span className={styles.barLabel} title={label}>{label}</span>
                    <span aria-label={`${count} requests`} className={styles.barTrack}><span className={styles.barFill} data-tone="indigo" style={{ width: `${(count / maxTypeCount) * 100}%` }}/></span>
                    <span className={styles.barValue}>{count}</span>
                  </div>)}
                </div> : <div className={styles.emptyState}><p className={styles.emptyTitle}>No document requests yet</p><p className={styles.emptyDescription}>Request totals will appear here when residents submit applications.</p></div>}
          </section>

          <section aria-labelledby="request-trends-title" className={styles.panel}>
            <header className={styles.panelHeader}>
              <div><p className={styles.kicker}>SERVICE DEMAND</p><h2 className={styles.panelTitle} id="request-trends-title">Monthly request volume</h2><p className={styles.panelHint}>Requests submitted per month over the past six months.</p></div>
              <Clock3 aria-hidden="true" color="#64748b" size={18}/>
            </header>
            {loading ? <div aria-label="Loading monthly request volume" className={styles.panelBody}><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/></div>
                : requestTrends.some(({ count }) => count > 0) ? <div aria-label={`Monthly request totals: ${requestTrends.map(({ month, count }) => `${month}: ${count}`).join(", ")}`} className={styles.monthTrend} role="img">
                  {requestTrends.map(({ month, count }) => <div className={styles.monthColumn} key={month} title={`${new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}: ${count} requests`}>
                    <span className={styles.monthValue}>{count}</span>
                    <span aria-hidden="true" className={styles.monthTrack}><span className={styles.monthFill} style={{ height: `${(count / maxMonthlyRequests) * 100}%` }}/></span>
                    <span aria-hidden="true" className={styles.monthLabel}>{new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}</span>
                  </div>)}
                </div> : <div className={styles.emptyState}><p className={styles.emptyTitle}>No requests in this period</p><p className={styles.emptyDescription}>Monthly totals will appear here when residents submit requests.</p></div>}
          </section>
        </div>

        <div className={styles.analysisStack}>
          <section aria-labelledby="request-status-title" className={styles.panel}>
            <header className={styles.panelHeader}>
              <div><p className={styles.kicker}>PROCESSING OVERVIEW</p><h2 className={styles.panelTitle} id="request-status-title">Request status</h2></div>
              <span className={styles.metricLabel}>{loading ? "—" : `${totalRequests.toLocaleString("en-PH")} total`}</span>
            </header>
            {loading ? <div aria-label="Loading request statuses" className={styles.panelBody}><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/></div> : <div className={styles.statusChart}>
              <div aria-label={`Request status breakdown for ${totalRequests} requests`} className={styles.donut} role="img" style={{ background: donutBackground }}>
                <div className={styles.donutHole}><span className={styles.donutValue}>{totalRequests}</span><span className={styles.donutLabel}>requests</span></div>
              </div>
              <div className={styles.legend}>
                {requestStatusMeta.map(({ key, label, tone }) => <div className={styles.legendItem} key={key}>
                  <span className={styles.legendName}><span aria-hidden="true" className={styles.legendDot} data-tone={tone}/>{label}</span>
                  <span className={styles.legendValue}>{requestCounts[key] ?? 0}</span>
                </div>)}
              </div>
            </div>}
          </section>

          <section aria-labelledby="recent-activity-title" className={styles.panel}>
            <header className={styles.panelHeader}>
              <div><p className={styles.kicker}>AUDIT TRAIL</p><h2 className={styles.panelTitle} id="recent-activity-title">Recent activity</h2></div>
              <Link aria-label="View all administrative activity" className="button-secondary min-h-8 px-2.5 text-[10px]" href="/admin/activity">View all <ArrowUpRight size={13}/></Link>
            </header>
            {loading ? <div className={styles.panelBody}><div className={`${styles.skeleton} ${styles.skeletonLine}`}/><div className={`${styles.skeleton} ${styles.skeletonLine}`}/></div>
                : recentActivities.length ? <div className={styles.activityList}>
                  {recentActivities.map((item) => <article className={styles.activityItem} key={item.id}>
                    <span aria-hidden="true" className={styles.activityIcon}><Activity size={14}/></span>
                    <div className={styles.activityText}>
                      <p className={styles.activityLabel}>{item.label}</p>
                      <p className={styles.activityDetail}>Recorded by {item.actor}</p>
                    </div>
                    <time className={styles.activityTime} dateTime={item.date}>{new Date(item.date).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</time>
                  </article>)}
                </div> : <div className={styles.emptyState}><p className={styles.emptyTitle}>No activity recorded</p><p className={styles.emptyDescription}>Administrative and verification events will appear here.</p></div>}
          </section>
        </div>
      </div>

      <section aria-labelledby="quick-access-title">
        <header className={styles.panelHeader}>
          <div><p className={styles.kicker}>WORKSPACE</p><h2 className={styles.panelTitle} id="quick-access-title">Quick access</h2></div>
        </header>
        <div className={styles.quickLinks}>
          {quickLinks.map(({ href, title, caption, icon: Icon }) => <Link className={styles.quickLink} href={href} key={href}>
            <span aria-hidden="true" className={styles.quickIcon}><Icon size={16}/></span>
            <span><span className={styles.quickTitle}>{title}</span><span className={styles.quickCaption}>{caption}</span></span>
            <ArrowUpRight aria-hidden="true" className="ml-auto shrink-0 text-slate-400" size={14}/>
          </Link>)}
        </div>
      </section>
    </section>);
}
