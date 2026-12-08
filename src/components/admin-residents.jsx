"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Search, UserRound, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
const sessionErrorMessage = "Your administrator session is missing or expired. Sign in again to access resident profiles.";
class AuthenticationRequiredError extends Error {
    constructor() {
        super(sessionErrorMessage);
        this.name = "AuthenticationRequiredError";
    }
}
async function fetchResidents(sitio, status, cursor, signal) {
    const params = new URLSearchParams();
    if (sitio)
        params.set("sitio", sitio);
    if (status !== "all")
        params.set("status", status);
    if (cursor)
        params.set("cursor", cursor);
    const response = await fetch(`/api/v1/admin/residents?${params}`, { cache: "no-store", signal });
    const result = await readJsonResponse(response, "Resident accounts could not be loaded.");
    if (response.status === 401)
        throw new AuthenticationRequiredError();
    if (!response.ok)
        throw new Error(result.error ?? "Resident accounts could not be loaded.");
    return result;
}
export function AdminResidentsList() {
    const [residents, setResidents] = useState([]);
    const [sitioFilter, setSitioFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [nextCursor, setNextCursor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [sessionExpired, setSessionExpired] = useState(false);
    const reduceMotion = useReducedMotion();
    const load = useCallback(async (sitio, status, cursor, append = false) => {
        setLoading(true);
        setError("");
        setSessionExpired(false);
        try {
            const result = await fetchResidents(sitio, status, cursor);
            setResidents((current) => append ? [...current, ...result.residents] : result.residents);
            setNextCursor(result.nextCursor);
        }
        catch (reason) {
            if (reason instanceof AuthenticationRequiredError) {
                setSessionExpired(true);
                setResidents([]);
                setNextCursor(null);
            }
            setError(reason instanceof Error ? reason.message : "Resident accounts could not be loaded.");
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        void fetchResidents("", "all", undefined, controller.signal)
            .then((result) => {
            setResidents(result.residents);
            setNextCursor(result.nextCursor);
        })
            .catch((reason) => {
            if (!controller.signal.aborted) {
                if (reason instanceof AuthenticationRequiredError)
                    setSessionExpired(true);
                setError(reason instanceof Error ? reason.message : "Resident accounts could not be loaded.");
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, []);
    function searchResidents(event) {
        event.preventDefault();
        void load(sitioFilter.trim(), statusFilter);
    }
    return (<section className="card overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#edf0ed] p-4">
        <div>
          <p className="eyebrow">RESIDENT DIRECTORY</p>
          <h2 className="mt-1 text-[15px] font-semibold">Resident accounts</h2>
          <p className="mt-1 text-[10px] text-[#87928a]">Filter by registration status or sitio/purok. Profile access is recorded.</p>
        </div>
        <form className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:w-auto sm:grid-cols-[minmax(180px,1fr)_auto]" onSubmit={searchResidents}>
          <label className="sr-only" htmlFor="resident-sitio">Filter by Purok or Sitio</label>
          <input autoComplete="off" className="field min-h-[36px] min-w-0 text-[11px]" id="resident-sitio" onChange={(event) => setSitioFilter(event.target.value)} placeholder="Purok / Sitio" type="search" value={sitioFilter}/>
          <button aria-label="Search residents" className="button-secondary min-h-[36px] px-3" disabled={loading} type="submit"><Search size={14}/></button>
            <label className="sr-only" htmlFor="resident-status">Filter by account status</label>
            <select className="field col-span-2 min-h-[36px] min-w-0 text-[11px]" id="resident-status" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
              <option value="all">All statuses</option>
              <option value="pending">Pending approval</option>
              <option value="active">Active</option>
              <option value="rejected">Declined</option>
            </select>
        </form>
      </div>
      {error && <p aria-live="polite" className="m-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d]">{error}</p>}
      {sessionExpired && <p className="mx-4 -mt-2 text-[11px] text-[#64746a]"><Link className="font-semibold text-[#145b43] underline" href="/login">Sign in again</Link> to continue filtering resident records.</p>}
      <div className="divide-y divide-[#f0f2ef]">
        {residents.map((resident, index) => <motion.div animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 5 }} key={resident.id} layout={!reduceMotion} transition={{ delay: reduceMotion ? 0 : Math.min(index, 5) * 0.02, duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}>
          <Link className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8faf7]" href={`/admin/residents/${resident.id}`}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eff4ef] text-[#60836e]"><UserRound size={16}/></span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-semibold text-[#46564b]">{resident.fullName || "Profile not completed"}</span>
              <span className="mt-0.5 block truncate text-[10px] text-[#839087]">{resident.email}</span>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="mr-auto text-[9px] text-[#839087]">{resident.sitio ? `Sitio / Purok: ${resident.sitio}` : ""}</span>
            <span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${resident.isActive ? "bg-[#eef6ef] text-[#588166]" : resident.isRejected ? "bg-[#fff3f0] text-[#a46b5c]" : "bg-[#fff8e8] text-[#9a7431]"}`}>{resident.isActive ? "Active" : resident.isRejected ? "Declined" : "Pending approval"}</span>
            <time className="hidden text-[9px] text-[#909b94] sm:block" dateTime={resident.createdAt}>{new Date(resident.createdAt).toLocaleDateString("en-PH", { dateStyle: "medium" })}</time>
          </span>
          </Link>
        </motion.div>)}
        {!loading && residents.length === 0 && !error && <div className="px-4 py-10 text-center">
          <Users className="mx-auto text-[#8b978f]" size={20}/>
          <p className="mt-2 text-[11px] text-[#8b978f]">No resident accounts found.</p>
        </div>}
        {loading && residents.length === 0 && <p className="px-4 py-8 text-center text-[11px] text-[#8b978f]">Loading resident accounts…</p>}
      </div>
      {nextCursor && <div className="flex justify-center border-t border-[#edf0ed] p-3">
        <button className="button-secondary min-h-[34px] px-4 text-[10px]" disabled={loading} onClick={() => void load(sitioFilter.trim(), statusFilter, nextCursor, true)} type="button">{loading ? "Loading…" : "Load more residents"}</button>
      </div>}
    </section>);
}
