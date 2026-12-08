"use client";
import { useEffect, useState } from "react";
import { Check, LoaderCircle, UserCheck, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
export function StaffResidentApprovals() {
    const [residents, setResidents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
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
            if (!controller.signal.aborted)
                setResidents(result.residents);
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
    }, []);
    async function approveResident(resident) {
        setBusyId(resident.id);
        setError("");
        setNotice("");
        try {
            const response = await fetch(`/api/v1/staff/residents/${resident.id}/activation`, { method: "PATCH" });
            const result = await readJsonResponse(response, "This resident account could not be approved.");
            if (!response.ok)
                throw new Error(result.error ?? "This resident account could not be approved.");
            setResidents((current) => current.filter((entry) => entry.id !== resident.id));
            setNotice(`${resident.fullName || resident.email} can now sign in.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "This resident account could not be approved.");
        }
        finally {
            setBusyId(null);
        }
    }
    return (<section aria-labelledby="resident-approvals-title" className="card mt-6 overflow-hidden">
      <div className="border-b border-[#edf0ed] p-4">
        <p className="eyebrow">ACCOUNT REVIEW</p>
        <h2 className="mt-1 text-[16px] font-semibold" id="resident-approvals-title">Resident accounts awaiting approval</h2>
        <p className="mt-1 text-[10px] text-[#87928a]">Review the submitted name and local address before activating resident access.</p>
      </div>
      {error && <p aria-live="polite" className="m-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d]">{error}</p>}
      {notice && <p aria-live="polite" className="m-4 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-3 py-2.5 text-[11px] text-[#3d754e]">{notice}</p>}
      {loading ? (<div className="flex justify-center py-8"><LoaderCircle className="animate-spin text-[#83958a]" size={17}/></div>) : residents.length ? (<div className="divide-y divide-[#edf0ed]">
          {residents.map((resident) => (<div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" key={resident.id}>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-[#46564b]">{resident.fullName || "Profile not completed"}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#839087]">{resident.email}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#839087]">{resident.localAddress || resident.sitio || "Local address not provided"}</p>
                <time className="mt-0.5 block text-[9px] text-[#9aa49d]" dateTime={resident.createdAt}>Registered {new Date(resident.createdAt).toLocaleDateString("en-PH", { dateStyle: "medium" })}</time>
              </div>
              <button aria-busy={busyId === resident.id} className="button-primary min-h-[34px] shrink-0 px-3 text-[10px]" disabled={busyId !== null} onClick={() => void approveResident(resident)} type="button">
                {busyId === resident.id ? <LoaderCircle className="animate-spin" size={13}/> : <UserCheck size={13}/>}
                Approve account
              </button>
            </div>))}
        </div>) : (<div className="flex flex-col items-center px-4 py-8 text-center">
          <Users className="text-[#8b978f]" size={20}/>
          <p className="mt-2 text-[11px] font-semibold text-[#68766d]">No accounts are waiting for review.</p>
        </div>)}
      {!loading && residents.length > 0 && <p className="flex items-center gap-1.5 border-t border-[#edf0ed] px-4 py-3 text-[9px] text-[#89958d]"><Check size={11}/>Approval actions are recorded in the activity log.</p>}
    </section>);
}
