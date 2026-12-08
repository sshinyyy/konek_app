"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, CircleAlert, LoaderCircle, LockKeyhole, ShieldCheck, UserPlus, Users } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";

const ADMIN_ACCOUNT_LIMIT = 5;
const emptyForm = { email: "", password: "", confirmation: "" };

async function fetchAdministrators(signal) {
    const response = await fetch("/api/v1/admin/administrators", { cache: "no-store", signal });
    const result = await readJsonResponse(response, "Administrator accounts could not be loaded.");
    if (!response.ok)
        throw new Error(result.error ?? "Administrator accounts could not be loaded.");
    return result;
}

export function AdministratorAccountManager({ currentAdminId }) {
    const [administrators, setAdministrators] = useState([]);
    const [count, setCount] = useState(0);
    const [limit, setLimit] = useState(ADMIN_ACCOUNT_LIMIT);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [form, setForm] = useState(emptyForm);
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        const controller = new AbortController();
        void fetchAdministrators(controller.signal)
            .then((result) => {
            if (!controller.signal.aborted) {
                setAdministrators(result.administrators);
                setCount(result.count);
                setLimit(result.limit);
            }
        })
            .catch((reason) => {
            if (!controller.signal.aborted) {
                setError(reason instanceof Error ? reason.message : "Administrator accounts could not be loaded.");
                setLoadFailed(true);
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, []);

    async function createAdministrator(event) {
        event.preventDefault();
        if (busy)
            return;
        if (form.password !== form.confirmation) {
            setError("The password and confirmation do not match.");
            return;
        }
        if (count >= limit) {
            setError("The five-account administrator limit has been reached.");
            return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/v1/admin/administrators", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: form.email, password: form.password }),
            });
            const result = await readJsonResponse(response, "The administrator account could not be created.");
            if (!response.ok)
                throw new Error(result.error ?? "The administrator account could not be created.");
            setAdministrators((current) => [...current, result].sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt)));
            setCount((current) => current + 1);
            setForm(emptyForm);
            setNotice(`Administrator account for ${result.email} created. Share its temporary password securely.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The administrator account could not be created.");
        }
        finally {
            setBusy(false);
        }
    }

    const remaining = Math.max(0, limit - count);
    const entrance = {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.24, ease: "easeOut" } },
    };

    return <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(300px,.92fr)]">
      <motion.section animate="visible" aria-labelledby="create-admin-title" className="card overflow-hidden" initial="hidden" variants={entrance}>
        <div className="border-b border-[#e6ece6] bg-[#fbfcfa] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dce7dc] bg-white text-[#52775f]"><UserPlus aria-hidden="true" size={18}/></span>
            <div>
              <p className="eyebrow">PRIVILEGED ACCESS</p>
              <h2 className="mt-1 text-[17px] font-semibold text-[#304238]" id="create-admin-title">Create administrator account</h2>
              <p className="mt-1 text-[11px] leading-5 text-[#748178]">Create a trusted account for someone authorized to manage barangay settings, staff access, and resident records.</p>
            </div>
          </div>
        </div>

        {error && <p aria-live="assertive" className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d] sm:mx-6"><CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={14}/>{error}</p>}
        {notice && <p aria-live="polite" className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-3 py-2.5 text-[11px] text-[#3d754e] sm:mx-6"><Check aria-hidden="true" className="mt-0.5 shrink-0" size={14}/>{notice}</p>}

        {loading ? <div className="flex items-center justify-center gap-2 p-8 text-[11px] text-[#859189]"><LoaderCircle aria-hidden="true" className="animate-spin" size={14}/>Verifying the administrator limit…</div> : loadFailed ? <div className="p-5 sm:p-6">
          <div className="rounded-xl border border-[#f0d5d0] bg-[#fff6f4] p-4 text-[11px] leading-5 text-[#a14d3d]">The current administrator count could not be verified, so account creation is disabled. Refresh the page and try again.</div>
        </div> : count >= limit ? <div className="p-5 sm:p-6">
          <div className="rounded-xl border border-[#e7e2d5] bg-[#fcfaf4] p-4">
            <p className="text-[12px] font-semibold text-[#62583e]">Administrator account limit reached</p>
            <p className="mt-1 text-[11px] leading-5 text-[#81785f]">All five administrator slots are in use. Disabled accounts still count toward the limit to prevent slots from being reused.</p>
          </div>
        </div> : <form className="space-y-4 p-5 sm:p-6" onSubmit={createAdministrator}>
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-[#536157]" htmlFor="admin-email">Administrator email</label>
            <input autoComplete="email" className="field min-h-11 text-[12px]" id="admin-email" maxLength={320} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} placeholder="name@example.com" required type="email" value={form.email}/>
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-[#536157]" htmlFor="admin-password">Temporary password</label>
            <input autoComplete="new-password" className="field min-h-11 text-[12px]" id="admin-password" maxLength={128} minLength={12} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} required type="password" value={form.password}/>
            <p className="mt-1.5 text-[10px] leading-4 text-[#89958d]">At least 12 characters, with at least one letter and one number.</p>
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-[#536157]" htmlFor="admin-password-confirm">Confirm temporary password</label>
            <input autoComplete="new-password" className="field min-h-11 text-[12px]" id="admin-password-confirm" maxLength={128} minLength={12} onChange={(event) => setForm((current) => ({ ...current, confirmation: event.target.value }))} required type="password" value={form.confirmation}/>
          </div>
          <button aria-busy={busy} className="button-primary min-h-11 w-full justify-center px-4 text-[11px]" disabled={busy || loading || count >= limit} type="submit">
            {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" size={15}/> : <UserPlus aria-hidden="true" size={15}/>}
            {busy ? "Creating account…" : "Create administrator"}
          </button>
          <p className="text-center text-[10px] leading-4 text-[#89958d]">Use a temporary password and share it with the administrator through a secure channel.</p>
        </form>}
      </motion.section>

      <motion.section animate="visible" aria-labelledby="admin-capacity-title" className="card overflow-hidden" initial="hidden" transition={{ delay: reduceMotion ? 0 : 0.07 }} variants={entrance}>
        <div className="border-b border-[#e6ece6] p-5">
          <p className="eyebrow">ACCOUNT CAPACITY</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#304238]" id="admin-capacity-title">Administrator accounts</h2>
            <span aria-label={`${count} of ${limit} accounts created`} className="text-[12px] font-semibold text-[#52775f]">{loading ? "—" : `${count} / ${limit}`}</span>
          </div>
          <div aria-hidden="true" className="mt-3 grid grid-cols-5 gap-1.5">
            {Array.from({ length: limit }, (_, index) => <motion.span animate={index < count && !reduceMotion ? { scaleY: [0.75, 1] } : undefined} className={`h-1.5 origin-bottom rounded-full ${index < count ? "bg-[#63866d]" : "bg-[#e7ece7]"}`} key={index} transition={{ delay: reduceMotion ? 0 : index * 0.035, duration: 0.18 }}/>)}
          </div>
          <p className="mt-2 text-[10px] text-[#89958d]">{loading ? "Checking account capacity…" : `${remaining} ${remaining === 1 ? "slot" : "slots"} remaining`}</p>
        </div>
        <div className="divide-y divide-[#edf0ed]">
          {loading && <div className="flex items-center justify-center gap-2 px-4 py-8 text-[11px] text-[#859189]"><LoaderCircle aria-hidden="true" className="animate-spin" size={14}/>Loading accounts…</div>}
          {!loading && administrators.map((administrator, index) => <motion.div animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3 px-4 py-3.5" initial={{ opacity: 0, x: 8 }} key={administrator.id} transition={{ delay: reduceMotion ? 0 : index * 0.04, duration: reduceMotion ? 0 : 0.2 }}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eff4ef] text-[#60836e]"><ShieldCheck aria-hidden="true" size={16}/></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-semibold text-[#46564b]">{administrator.email}</span>
              <span className="mt-0.5 block text-[9px] text-[#89958d]">Administrator {administrator.isActive ? "· Active" : "· Disabled"}</span>
            </span>
            {administrator.id === currentAdminId && <span className="rounded-full bg-[#f3f5f2] px-2 py-1 text-[8px] font-semibold text-[#748178]">You</span>}
          </motion.div>)}
          {!loading && administrators.length === 0 && <div className="flex flex-col items-center px-4 py-8 text-center">
            <Users aria-hidden="true" className="text-[#8b978f]" size={20}/>
            <p className="mt-2 text-[11px] font-semibold text-[#68766d]">No administrator accounts found.</p>
          </div>}
        </div>
        <div className="flex items-start gap-2 border-t border-[#edf0ed] bg-[#fbfcfa] px-4 py-3 text-[9px] leading-4 text-[#89958d]">
          <LockKeyhole aria-hidden="true" className="mt-0.5 shrink-0" size={12}/>
          <p>Five accounts total, including the original administrator. Disabled accounts remain in the count. Every creation is recorded in the activity log.</p>
        </div>
      </motion.section>
    </div>;
}
