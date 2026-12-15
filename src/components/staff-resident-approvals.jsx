"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, FileCheck2, LoaderCircle, UserCheck, UserRoundX, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import styles from "./dashboard.module.css";
const noop = () => {};
export function StaffResidentApprovals({ onCountChange = noop }) {
    const [residents, setResidents] = useState([]);
    const [pendingCount, setPendingCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [declineReasons, setDeclineReasons] = useState({});
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const reduceMotion = useReducedMotion();
    useEffect(() => {
        const controller = new AbortController();
        void fetch("/api/v1/staff/residents", { cache: "no-store", signal: controller.signal })
            .then(async (response) => {
            const result = await readJsonResponse(response, "Pending resident accounts could not be loaded.");
            if (!response.ok)
                throw new Error(result.error ?? "Pending resident accounts could not be loaded.");
            return result;
        })
            .then((result) => {
            if (!controller.signal.aborted) {
                setResidents(result.residents);
                setPendingCount(result.pendingCount ?? result.residents.length);
                onCountChange(result.pendingCount ?? result.residents.length);
            }
        })
            .catch((reason) => {
            if (!controller.signal.aborted)
                setError(reason instanceof Error ? reason.message : "Pending resident accounts could not be loaded.");
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [onCountChange]);
    async function approveResident(resident) {
        setBusyId(resident.id);
        setError("");
        setNotice("");
        try {
            const response = await fetch(`/api/v1/staff/residents/${resident.id}/activation`, { method: "PATCH" });
            const result = await readJsonResponse(response, "This resident account could not be approved.");
            if (!response.ok)
                throw new Error(result.error ?? "This resident account could not be approved.");
            const remainingResidents = residents.filter((entry) => entry.id !== resident.id);
            const remainingCount = Math.max(0, pendingCount - 1);
            setResidents(remainingResidents);
            setPendingCount(remainingCount);
            onCountChange(remainingCount);
            setNotice(`${resident.fullName || resident.email} can now sign in.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "This resident account could not be approved.");
        }
        finally {
            setBusyId(null);
        }
    }
    async function declineResident(resident) {
        const reason = declineReasons[resident.id]?.trim();
        if (!reason) {
            setError("Enter a reason before declining this account.");
            return;
        }
        setBusyId(resident.id);
        setError("");
        setNotice("");
        try {
            const response = await fetch(`/api/v1/staff/residents/${resident.id}/decision`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "decline", reason }),
            });
            const result = await readJsonResponse(response, "This resident account could not be declined.");
            if (!response.ok)
                throw new Error(result.error ?? "This resident account could not be declined.");
            const remainingResidents = residents.filter((entry) => entry.id !== resident.id);
            const remainingCount = Math.max(0, pendingCount - 1);
            setResidents(remainingResidents);
            setPendingCount(remainingCount);
            onCountChange(remainingCount);
            setDeclineReasons((current) => {
                const next = { ...current };
                delete next[resident.id];
                return next;
            });
            setNotice(`${resident.fullName || resident.email}'s account was declined.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "This resident account could not be declined.");
        }
        finally {
            setBusyId(null);
        }
    }
    return (<motion.section animate={{ opacity: 1, y: 0 }} aria-labelledby="resident-approvals-title" className={`card mt-6 overflow-hidden ${styles.panel}`} initial={{ opacity: 0, y: 8 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} id="resident-approvals">
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.kicker}>ACCOUNT REVIEW</p>
          <h2 className={styles.panelTitle} id="resident-approvals-title">Resident accounts awaiting approval</h2>
          <p className={styles.panelHint}>Review the applicant&apos;s address and supporting residency documents before deciding on access.</p>
        </div>
      </div>
      {error && <p aria-live="polite" className="m-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d]">{error}</p>}
      {notice && <p aria-live="polite" className="m-4 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-3 py-2.5 text-[11px] text-[#3d754e]">{notice}</p>}
      {loading ? (<div className="flex justify-center py-8"><LoaderCircle className="animate-spin text-[#83958a]" size={17}/></div>) : residents.length ? (<div className="divide-y divide-[#edf0ed]">
          {residents.map((resident, index) => (<motion.div animate={{ opacity: 1, y: 0 }} className={styles.requestItem} initial={{ opacity: 0, y: 6 }} key={resident.id} transition={{ delay: reduceMotion ? 0 : Math.min(index, 5) * 0.025, duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-slate-800">{resident.fullName || "Profile not completed"}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#839087]">{resident.email}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#839087]">{resident.localAddress || resident.sitio || "Local address not provided"}</p>
                <time className="mt-0.5 block text-[9px] text-[#9aa49d]" dateTime={resident.createdAt}>Registered {new Date(resident.createdAt).toLocaleDateString("en-PH", { dateStyle: "medium" })}</time>
                <p className="mt-2 text-[9px] font-semibold text-[#718078]">Supporting residency documents</p>
                {resident.proofs?.length > 0 ? <ul className="mt-1 space-y-1.5">
                  {resident.proofs.map((proof) => <li className="flex items-center gap-1.5 text-[9px] text-[#718078]" key={proof.id}>
                    <FileCheck2 size={11}/>
                    <span className="min-w-0 truncate">{proof.fileName}</span>
                    {proof.status === "CLEAN"
                        ? <a className="shrink-0 font-semibold text-[#145b43] underline" href={`/api/v1/application-status/proofs/${proof.id}/download`} rel="noreferrer" target="_blank">View document</a>
                        : <span className="shrink-0">{proof.status === "REJECTED" ? "Rejected by security scan" : "Security scan in progress"}</span>}
                  </li>)}
                </ul> : <p className="mt-1 text-[9px] text-[#839087]">No supporting documents submitted.</p>}
              </div>
              <div className="flex min-w-[190px] shrink-0 flex-col gap-2 sm:w-[220px]">
                <button aria-busy={busyId === resident.id} className="button-primary min-h-[34px] justify-center px-3 text-[10px]" disabled={busyId !== null} onClick={() => {
                      if (window.confirm(`Approve ${resident.fullName || resident.email} to sign in?`))
                          void approveResident(resident);
                  }} type="button">
                  {busyId === resident.id ? <LoaderCircle className="animate-spin" size={13}/> : <UserCheck size={13}/>}
                  Approve account
                </button>
                <label className="sr-only" htmlFor={`resident-decline-reason-${resident.id}`}>Reason for declining {resident.fullName || resident.email}</label>
                <textarea className="field min-h-[58px] resize-y text-[10px]" disabled={busyId !== null} id={`resident-decline-reason-${resident.id}`} maxLength={1000} onChange={(event) => setDeclineReasons((current) => ({ ...current, [resident.id]: event.target.value }))} placeholder="Reason required to decline" value={declineReasons[resident.id] ?? ""}/>
                <button aria-busy={busyId === resident.id} className="button-secondary min-h-[34px] justify-center px-3 text-[10px] text-[#9a5047]" disabled={busyId !== null || !declineReasons[resident.id]?.trim()} onClick={() => {
                      if (window.confirm(`Decline ${resident.fullName || resident.email}'s account?`))
                          void declineResident(resident);
                  }} type="button">
                  {busyId === resident.id ? <LoaderCircle className="animate-spin" size={13}/> : <UserRoundX size={13}/>}
                  Decline account
                </button>
              </div>
            </motion.div>))}
        </div>) : (<div className="flex flex-col items-center px-4 py-8 text-center">
          <Users className="text-[#8b978f]" size={20}/>
          <p className="mt-2 text-[11px] font-semibold text-[#68766d]">No accounts are waiting for review.</p>
        </div>)}
      {!loading && residents.length > 0 && <p className="flex items-center gap-1.5 border-t border-[#edf0ed] px-4 py-3 text-[9px] text-[#89958d]"><Check size={11}/>Approval actions are recorded in the activity log.</p>}
    </motion.section>);
}
