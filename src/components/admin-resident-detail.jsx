"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, LoaderCircle, LockKeyhole, UserRound, UserRoundCheck, UserRoundX } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
function displayDate(value) {
    return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}
function ProfileField({ label, value }) {
    return (<div className="min-w-0 rounded-lg bg-[#f8faf7] px-3 py-2.5">
      <dt className="text-[9px] font-semibold uppercase tracking-wide text-[#89958d]">{label}</dt>
      <dd className="mt-1 break-words text-[11px] text-[#3d4d42]">{value || "Not provided"}</dd>
    </div>);
}
export function AdminResidentDetail({ residentId }) {
    const [resident, setResident] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [decisionError, setDecisionError] = useState("");
    const [decisionNotice, setDecisionNotice] = useState("");
    const [decisionBusy, setDecisionBusy] = useState(false);
    const [declineReason, setDeclineReason] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            try {
                const response = await fetch(`/api/v1/admin/residents/${residentId}`, { cache: "no-store", signal: controller.signal });
                const result = await readJsonResponse(response, "The resident profile could not be loaded.");
                if (!response.ok)
                    throw new Error(result.error ?? "The resident profile could not be loaded.");
                setResident(result);
            }
            catch (reason) {
                if (!controller.signal.aborted)
                    setError(reason instanceof Error ? reason.message : "The resident profile could not be loaded.");
            }
            finally {
                if (!controller.signal.aborted)
                    setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [residentId]);
    async function decideAccount(action) {
        if (!resident || decisionBusy)
            return;
        if (action === "decline" && !declineReason.trim()) {
            setDecisionError("Enter a reason before declining this account.");
            return;
        }
        const actionLabel = action === "approve" ? "approve" : "decline";
        if (!window.confirm(`Are you sure you want to ${actionLabel} ${resident.profile.fullName || resident.account.email}'s account?`))
            return;
        setDecisionBusy(true);
        setDecisionError("");
        setDecisionNotice("");
        try {
            const response = action === "approve"
                ? await fetch(`/api/v1/staff/residents/${residentId}/activation`, { method: "PATCH" })
                : await fetch(`/api/v1/admin/residents/${residentId}/decision`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "decline", reason: declineReason.trim() }),
                });
            const result = await readJsonResponse(response, `This resident account could not be ${actionLabel}d.`);
            if (!response.ok)
                throw new Error(result.error ?? `This resident account could not be ${actionLabel}d.`);
            setResident((current) => current ? {
                ...current,
                account: {
                    ...current.account,
                    isActive: action === "approve",
                    isRejected: action === "decline",
                    reviewMessage: action === "approve" ? null : declineReason.trim(),
                },
            } : current);
            setDecisionNotice(action === "approve" ? "Resident account approved. The resident can now sign in." : "Resident account declined. The account and profile have been retained.");
            setDeclineReason("");
        }
        catch (reason) {
            setDecisionError(reason instanceof Error ? reason.message : `This resident account could not be ${actionLabel}d.`);
        }
        finally {
            setDecisionBusy(false);
        }
    }
    return (<div className="mx-auto max-w-[1000px]">
      <Link className="button-secondary mb-5 min-h-[34px] px-3 text-[10px]" href="/admin/residents"><ArrowLeft size={13}/> Resident directory</Link>
      {loading && <p className="flex items-center gap-2 py-10 text-[12px] text-[#859189]"><LoaderCircle className="animate-spin" size={15}/>Loading resident profile…</p>}
      {error && <p aria-live="polite" className="rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[12px] text-[#a14d3d]">{error}</p>}
      {resident && <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eff4ef] text-[#60836e]"><UserRound size={19}/></span>
            <div><p className="eyebrow">RESIDENT PROFILE</p><h1 className="mt-1 text-[24px] font-semibold tracking-[-.03em] text-[#2e4135]">{resident.profile.fullName}</h1><p className="mt-1 text-[11px] text-[#7d8981]">{resident.account.email}</p></div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${resident.account.isActive ? "bg-[#eef6ef] text-[#588166]" : resident.account.isRejected ? "bg-[#fff3f0] text-[#a46b5c]" : "bg-[#fff8e8] text-[#9a7431]"}`}>{resident.account.isActive ? "Active account" : resident.account.isRejected ? "Declined account" : "Pending approval"}</span>
        </div>
        {decisionError && <p aria-live="polite" className="mb-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[11px] text-[#a14d3d]">{decisionError}</p>}
        {decisionNotice && <p aria-live="polite" className="mb-4 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-4 py-3 text-[11px] text-[#3d754e]">{decisionNotice}</p>}
        {!resident.account.isActive && !resident.account.isRejected && <section aria-labelledby="resident-account-review-title" className="card mb-4 p-4">
          <h2 className="text-[13px] font-semibold text-[#394a40]" id="resident-account-review-title">Account review</h2>
          <p className="mt-1 text-[10px] text-[#7d8981]">Approve the account to enable sign-in, or decline it with a recorded reason. Declined accounts are retained and cannot sign in.</p>
          <label className="mt-3 block text-[10px] font-semibold text-[#536157]" htmlFor="resident-decline-reason">Reason for declining</label>
          <textarea className="field mt-1.5 min-h-[72px] w-full resize-y text-[11px]" id="resident-decline-reason" maxLength={1000} onChange={(event) => setDeclineReason(event.target.value)} placeholder="Explain what needs correction or why the account cannot be approved." value={declineReason}/>
          <div className="mt-3 flex flex-wrap gap-2">
            <button aria-busy={decisionBusy} className="button-primary min-h-[36px] px-3 text-[10px]" disabled={decisionBusy} onClick={() => void decideAccount("approve")} type="button">
              {decisionBusy ? <LoaderCircle className="animate-spin" size={13}/> : <UserRoundCheck size={13}/>}Approve account
            </button>
            <button aria-busy={decisionBusy} className="button-secondary min-h-[36px] px-3 text-[10px] text-[#9a5047]" disabled={decisionBusy || !declineReason.trim()} onClick={() => void decideAccount("decline")} type="button">
              {decisionBusy ? <LoaderCircle className="animate-spin" size={13}/> : <UserRoundX size={13}/>}Decline account
            </button>
          </div>
        </section>}
        {resident.account.isRejected && <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[10px] text-[#a14d3d]"><Check aria-hidden="true" size={13}/>This account was declined and is retained for audit purposes.</div>}
        {resident.account.reviewMessage && <section className="card mb-4 p-4">
          <h2 className="text-[13px] font-semibold text-[#394a40]">Review message</h2>
          <p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-[#58675d]">{resident.account.reviewMessage}</p>
        </section>}
        {resident.proofs?.length > 0 && <section className="card mb-4 p-4">
          <h2 className="mb-1 text-[13px] font-semibold text-[#394a40]">Supporting residency documents</h2>
          <p className="mb-3 text-[10px] text-[#7d8981]">Files are checked for type and size, not malware-scanned. Open only expected documents.</p>
          <ul className="space-y-2">
            {resident.proofs.map((proof) => <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f8faf7] px-3 py-2.5" key={proof.id}>
              <span className="min-w-0 truncate text-[11px] text-[#46564b]">{proof.fileName}</span>
              <span className="flex items-center gap-2 text-[9px] text-[#718078]">
                <span>{proof.status === "CLEAN" ? "Scanned" : proof.status === "COMPLETE" ? "Not scanned" : proof.status === "REJECTED" ? "Invalid file" : "Processing"}</span>
                {["CLEAN", "COMPLETE"].includes(proof.status) && <a className="font-semibold text-[#145b43] underline" href={`/api/v1/application-status/proofs/${proof.id}/download`} rel="noreferrer" target="_blank">View / download</a>}
              </span>
            </li>)}
          </ul>
        </section>}
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#e5ebe4] bg-[#f7faf6] px-3 py-2.5 text-[10px] leading-5 text-[#6c7b70]">
          <LockKeyhole className="mt-0.5 shrink-0 text-[#63836e]" size={13}/>
          <p>Resident details are confidential. This profile access is recorded in the administration activity log.</p>
        </div>
        <section className="card mb-4 p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Personal information</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="First name" value={resident.profile.firstName}/>
            <ProfileField label="Middle name" value={resident.profile.middleName}/>
            <ProfileField label="Last name" value={resident.profile.lastName}/>
            <ProfileField label="Suffix" value={resident.profile.suffix}/>
            <ProfileField label="Date of birth" value={resident.profile.dateOfBirth}/>
            <ProfileField label="Gender" value={resident.profile.gender}/>
            <ProfileField label="Civil status" value={resident.profile.civilStatus}/>
            <ProfileField label="Mobile number" value={resident.profile.phone}/>
          </dl>
        </section>
        <section className="card mb-4 p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Address</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="Street" value={resident.profile.street}/>
            <ProfileField label="Purok / sitio" value={resident.profile.purokSitio}/>
            <ProfileField label="Local address" value={resident.profile.address}/>
          </dl>
        </section>
        <section className="card p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-[#394a40]">Account details</h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileField label="Account created" value={displayDate(resident.account.createdAt)}/>
            <ProfileField label="Last profile update" value={displayDate(resident.profile.updatedAt)}/>
          </dl>
        </section>
      </>}
    </div>);
}
