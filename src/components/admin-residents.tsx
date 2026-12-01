"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search, UserRound, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";

type Resident = {
  id: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  fullName: string;
  barangay: string;
};

type ResidentPage = { residents: Resident[]; nextCursor: string | null };

async function fetchResidents(search: string, cursor?: string, signal?: AbortSignal): Promise<ResidentPage> {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (cursor) params.set("cursor", cursor);
  const response = await fetch(`/api/v1/admin/residents?${params}`, { cache: "no-store", signal });
  const result = await readJsonResponse<ResidentPage & { error?: string }>(response, "Resident accounts could not be loaded.");
  if (!response.ok) throw new Error(result.error ?? "Resident accounts could not be loaded.");
  return result;
}

export function AdminResidentsList() {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [query, setQuery] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (search: string, cursor?: string, append = false) => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchResidents(search, cursor);
      setResidents((current) => append ? [...current, ...result.residents] : result.residents);
      setNextCursor(result.nextCursor);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Resident accounts could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchResidents("", undefined, controller.signal)
      .then((result) => {
        setResidents(result.residents);
        setNextCursor(result.nextCursor);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Resident accounts could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function searchResidents(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(query.trim());
  }

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#edf0ed] p-4">
        <div>
          <p className="eyebrow">RESIDENT DIRECTORY</p>
          <h2 className="mt-1 text-[15px] font-semibold">Resident accounts</h2>
          <p className="mt-1 text-[10px] text-[#87928a]">Search by email and open a resident profile. Profile access is recorded.</p>
        </div>
        <form className="flex w-full gap-2 sm:w-auto" onSubmit={searchResidents}>
          <label className="sr-only" htmlFor="resident-search">Search resident email</label>
          <input autoComplete="off" className="field min-h-[36px] min-w-0 text-[11px] sm:w-[260px]" id="resident-search" onChange={(event) => setQuery(event.target.value)} placeholder="Search by email" type="search" value={query} />
          <button aria-label="Search residents" className="button-secondary min-h-[36px] px-3" disabled={loading} type="submit"><Search size={14} /></button>
        </form>
      </div>
      {error && <p aria-live="polite" className="m-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d]">{error}</p>}
      <div className="divide-y divide-[#f0f2ef]">
        {residents.map((resident) => <Link className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8faf7]" href={`/admin/residents/${resident.id}`} key={resident.id}>
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eff4ef] text-[#60836e]"><UserRound size={16} /></span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-semibold text-[#46564b]">{resident.fullName || "Profile not completed"}</span>
              <span className="mt-0.5 block truncate text-[10px] text-[#839087]">{resident.email}{resident.barangay ? ` · Barangay ${resident.barangay}` : ""}</span>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${resident.isActive ? "bg-[#eef6ef] text-[#588166]" : "bg-[#fff3f0] text-[#a46b5c]"}`}>{resident.isActive ? "Active" : "Disabled"}</span>
            <time className="hidden text-[9px] text-[#909b94] sm:block" dateTime={resident.createdAt}>{new Date(resident.createdAt).toLocaleDateString("en-PH", { dateStyle: "medium" })}</time>
          </span>
        </Link>)}
        {!loading && residents.length === 0 && !error && <div className="px-4 py-10 text-center">
          <Users className="mx-auto text-[#8b978f]" size={20} />
          <p className="mt-2 text-[11px] text-[#8b978f]">No resident accounts found.</p>
        </div>}
        {loading && residents.length === 0 && <p className="px-4 py-8 text-center text-[11px] text-[#8b978f]">Loading resident accounts…</p>}
      </div>
      {nextCursor && <div className="flex justify-center border-t border-[#edf0ed] p-3">
        <button className="button-secondary min-h-[34px] px-4 text-[10px]" disabled={loading} onClick={() => void load(query.trim(), nextCursor, true)} type="button">{loading ? "Loading…" : "Load more residents"}</button>
      </div>}
    </section>
  );
}
