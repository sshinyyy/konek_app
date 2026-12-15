"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDownToLine, ArrowRight, Check, Clock3, FileCheck2, Files, LoaderCircle, RefreshCw, Search, ShieldCheck, UserRound, X } from "lucide-react";
import { requestStatusLabels } from "@/lib/request-presentation";
import { readJsonResponse } from "@/lib/client-response";
import { StaffResidentApprovals } from "@/components/staff-resident-approvals";
import styles from "./dashboard.module.css";
const titles = {
    BARANGAY_CLEARANCE: "Barangay clearance",
    CERTIFICATE_OF_RESIDENCY: "Certificate of residency",
    BARANGAY_ID: "Barangay ID",
    CERTIFICATE_OF_INDIGENCY: "Certificate of indigency",
};
const statusClass = {
    PENDING: styles.statusPending,
    IN_REVIEW: styles.statusReview,
    APPROVED: styles.statusApproved,
    ISSUED: styles.statusIssued,
    REJECTED: styles.statusRejected,
};
export function StaffDashboard({ initialProfile, section = "dashboard", initialPage, isAdministrator = false, }) {
    const router = useRouter();
    const [rows, setRows] = useState(initialPage?.requests ?? []);
    const [profile, setProfile] = useState(initialProfile);
    const [selected, setSelected] = useState(null);
    const [remarks, setRemarks] = useState("");
    const [filter, setFilter] = useState("ALL");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(!initialPage);
    const [loadingMore, setLoadingMore] = useState(false);
    const [nextPage, setNextPage] = useState(initialPage?.nextPage ?? null);
    const [totalCount, setTotalCount] = useState(initialPage?.totalCount ?? 0);
    const [statusCounts, setStatusCounts] = useState(initialPage?.counts ?? {});
    const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
    const [busy, setBusy] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const reduceMotion = useReducedMotion();
    const refresh = useCallback(async () => {
        try {
            const response = await fetch("/api/v1/requests?page=0", { cache: "no-store" });
            if (!response.ok) {
                const body = await readJsonResponse(response, "Requests could not be loaded.");
                throw new Error(body.error ?? "Requests could not be loaded.");
            }
            const body = await readJsonResponse(response, "Requests could not be loaded.");
            setRows(body.requests);
            setNextPage(body.nextPage);
            setTotalCount(body.totalCount ?? 0);
            setStatusCounts(body.counts ?? {});
            setSelected((previous) => previous ? body.requests.find((row) => row.id === previous.id) ?? null : null);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "Requests could not be loaded.");
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        if (initialPage)
            return;
        if (section === "profile")
            return;
        void fetch("/api/v1/requests?page=0", { cache: "no-store" })
            .then(async (response) => {
            const body = await readJsonResponse(response, "Requests could not be loaded.");
            if (!response.ok)
                throw new Error(body.error ?? "Requests could not be loaded.");
            return body;
        })
            .then((body) => {
            setRows(body.requests);
            setNextPage(body.nextPage);
            setTotalCount(body.totalCount ?? 0);
            setStatusCounts(body.counts ?? {});
        })
            .catch((reason) => setError(reason instanceof Error ? reason.message : "Requests could not be loaded."))
            .finally(() => setLoading(false));
    }, [initialPage, section]);
    async function loadMore() {
        if (nextPage === null || loadingMore)
            return;
        setLoadingMore(true);
        setError("");
        try {
            const response = await fetch(`/api/v1/requests?page=${nextPage}&includeSummary=false`, { cache: "no-store" });
            if (!response.ok) {
                const body = await readJsonResponse(response, "More requests could not be loaded.");
                throw new Error(body.error ?? "More requests could not be loaded.");
            }
            const body = await readJsonResponse(response, "More requests could not be loaded.");
            setRows((current) => {
                const existingIds = new Set(current.map((row) => row.id));
                return [...current, ...body.requests.filter((row) => !existingIds.has(row.id))];
            });
            setNextPage(body.nextPage);
            if (body.totalCount !== undefined)
                setTotalCount(body.totalCount);
            if (body.counts)
                setStatusCounts(body.counts);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "More requests could not be loaded.");
        }
        finally {
            setLoadingMore(false);
        }
    }
    const counts = {
        pending: statusCounts.PENDING ?? 0,
        review: statusCounts.IN_REVIEW ?? 0,
        issued: statusCounts.ISSUED ?? 0,
        rejected: statusCounts.REJECTED ?? 0,
    };
    const visible = rows.filter((row) => (filter === "ALL" || row.status === filter) &&
        (!search || `${row.referenceNo} ${row.resident?.fullName ?? ""} ${row.type}`.toLowerCase().includes(search.toLowerCase())));
    async function process(action) {
        if (!selected)
            return;
        if (action === "reject" && !window.confirm("Decline this request? The resident will see your review note."))
            return;
        if (action === "issue" && !window.confirm("Issue this certificate and make it available to the resident?"))
            return;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch(`/api/v1/requests/${selected.id}/decision`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(action === "review" ? { action } : { action, remarks }),
            });
            const body = await readJsonResponse(response, "This request could not be updated.");
            if (!response.ok)
                throw new Error(body.error ?? "This request could not be updated.");
            setNotice(action === "issue" ? `Document ${body.referenceNo} issued with QR verification.` : action === "reject" ? "Request declined and resident notified in their portal." : "Request moved into review.");
            setRemarks("");
            await refresh();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "This request could not be updated.");
        }
        finally {
            setBusy(false);
        }
    }
    async function saveProfile(event) {
        event.preventDefault();
        setSavingProfile(true);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/v1/staff/profile", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(profile),
            });
            const body = await readJsonResponse(response, "Your staff profile could not be saved.");
            if (!response.ok)
                throw new Error(body.error ?? "Your staff profile could not be saved.");
            setNotice(`Your ${isAdministrator ? "administrator" : "staff"} profile has been saved.`);
            router.refresh();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : `Your ${isAdministrator ? "administrator" : "staff"} profile could not be saved.`);
        }
        finally {
            setSavingProfile(false);
        }
    }
    const pageTitle = section === "dashboard" ? "Request queue" : `Your ${isAdministrator ? "administrator" : "staff"} profile`;
    const pageDescription = section === "dashboard" ? "Review resident accounts and requests, then issue verified documents." : `Manage the details shown in your ${isAdministrator ? "administrator" : "staff"} account.`;
    return (<div className={styles.dashboard}>
      <div className={styles.pageHeader}>
        <div className={styles.headingText}>
          <p className={styles.kicker}>{section === "dashboard" ? isAdministrator ? "ADMIN WORKSPACE" : "STAFF WORKSPACE" : isAdministrator ? "ADMIN ACCOUNT" : "STAFF PROFILE"}</p>
          <h1 className={styles.title}>{pageTitle}</h1>
          <p className={styles.description}>{pageDescription}</p>
        </div>
        {section === "dashboard" && <button aria-busy={loading} className="button-secondary" disabled={loading || busy} onClick={() => { setLoading(true); void refresh(); }} type="button"><RefreshCw className={loading ? "animate-spin" : ""} size={14}/> Refresh queue</button>}
      </div>

      {section === "dashboard" && <motion.div animate="visible" className={styles.metricGrid} initial="hidden" variants={{ hidden: {}, visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.05 } } }}>
        {[
                { title: "Resident approvals", count: pendingApprovalCount, note: "Accounts awaiting review", icon: UserRound, tone: "amber" },
                { title: "Requests to process", count: counts.pending, note: "New document requests", icon: Clock3, tone: "amber" },
                { title: "In review", count: counts.review, note: "Currently being processed", icon: Search, tone: "indigo" },
                { title: "Certificates issued", count: counts.issued, note: "All-time issued total", icon: FileCheck2, tone: "teal" },
            ].map(({ title, count, note, icon: Icon, tone }) => <motion.article className={styles.metricCard} key={title} variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.22 } } }}>
              <div><p className={styles.metricLabel}>{title}</p><p className={styles.metricValue}>{loading && title !== "Resident approvals" ? "—" : count.toLocaleString("en-PH")}</p><p className={styles.metricNote}>{note}</p></div>
              <span className={styles.metricIcon} data-tone={tone}><Icon aria-hidden="true" size={17}/></span>
            </motion.article>)}
      </motion.div>}

      {section === "dashboard" && <StaffResidentApprovals onCountChange={setPendingApprovalCount}/>}

      {section === "profile" && <section className="card mt-6 max-w-[820px] p-5 sm:p-7">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><UserRound size={17}/></span>
          <div><h2 className="text-[16px] font-semibold">Profile details</h2><p className="mt-1 text-[11px] text-[#87928a]">Update the details shown in your {isAdministrator ? "administrator" : "staff"} account.</p></div>
        </div>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
          <label className="text-[11px] font-semibold text-[#536157]">First name
            <input autoComplete="given-name" className="field mt-1.5 min-h-[38px] text-[11px]" maxLength={150} onChange={(event) => setProfile((current) => ({ ...current, firstName: event.target.value }))} required value={profile.firstName}/>
          </label>
          <label className="text-[11px] font-semibold text-[#536157]">Middle name
            <input autoComplete="additional-name" className="field mt-1.5 min-h-[38px] text-[11px]" maxLength={80} onChange={(event) => setProfile((current) => ({ ...current, middleName: event.target.value }))} value={profile.middleName}/>
          </label>
          <label className="text-[11px] font-semibold text-[#536157]">Last name
            <input autoComplete="family-name" className="field mt-1.5 min-h-[38px] text-[11px]" maxLength={80} onChange={(event) => setProfile((current) => ({ ...current, lastName: event.target.value }))} required value={profile.lastName}/>
          </label>
          <label className="text-[11px] font-semibold text-[#536157]">Job title
            <input autoComplete="organization-title" className="field mt-1.5 min-h-[38px] text-[11px]" maxLength={150} minLength={2} onChange={(event) => setProfile((current) => ({ ...current, jobTitle: event.target.value }))} placeholder={isAdministrator ? "e.g. Barangay Administrator" : "e.g. Barangay Secretary"} required value={profile.jobTitle}/>
          </label>
          <label className="text-[11px] font-semibold text-[#536157]">Contact number
            <input autoComplete="tel" className="field mt-1.5 min-h-[38px] text-[11px]" onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))} pattern="\+?[0-9 ()-]{7,20}" placeholder="+63 9XX XXX XXXX" required value={profile.phone}/>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0ed] pt-4 sm:col-span-2">
            <p className="text-[10px] text-[#87928a]">Your name and contact number are encrypted in storage.</p>
            <button className="button-primary min-h-[36px] text-[10px]" disabled={savingProfile} type="submit">{savingProfile ? <LoaderCircle className="animate-spin" size={14}/> : <Check size={14}/>} Save profile</button>
          </div>
        </form>
      </section>}

      {notice && <p aria-live="polite" className="mt-4 flex items-center gap-2 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-4 py-3 text-[12px] text-[#3d754e]"><Check size={14}/>{notice}</p>}
      {error && <p aria-live="polite" className="mt-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[12px] text-[#a14d3d]">{error}</p>}

      {section === "dashboard" && <div className={styles.staffLayout}>
        <section className={`card min-w-0 overflow-hidden ${styles.panel}`}>
          <div className={styles.queueHeader}>
            <h2 className={styles.panelTitle}>Applications</h2>
            <label className="relative min-w-[150px] flex-1 sm:max-w-[190px]"><Search className="absolute left-2.5 top-3 text-[#87948b]" size={14}/><input aria-label="Search requests" className="field min-h-[40px] pl-8 text-[11px]" onChange={(event) => setSearch(event.target.value)} placeholder="Search name or ref." value={search}/></label>
          </div>
          <div className="flex gap-1 overflow-x-auto border-b border-[#edf0ed] px-3 py-2">
            {[["ALL", "All"], ["PENDING", requestStatusLabels.PENDING], ["IN_REVIEW", requestStatusLabels.IN_REVIEW], ["APPROVED", requestStatusLabels.APPROVED], ["ISSUED", requestStatusLabels.ISSUED], ["REJECTED", requestStatusLabels.REJECTED]].map(([value, label]) => (<button aria-pressed={filter === value} className={`min-h-[40px] shrink-0 rounded-md px-3 py-1.5 text-[10px] font-semibold ${filter === value ? "bg-[#eaf2eb] text-[#175b43]" : "text-[#68766d] hover:bg-[#f6f8f5]"}`} key={value} onClick={() => setFilter(value)} type="button">{label}</button>))}
          </div>
          {loading ? <div className="flex justify-center py-12"><LoaderCircle className="animate-spin text-[#83958a]" size={17}/></div>
                : visible.length === 0 ? <div className="px-5 py-12 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#f0f4ef] text-[#799481]"><Files size={18}/></span><p className="mt-3 text-[12px] font-semibold text-[#526057]">No matching requests</p><p className="mt-1 text-[10px] text-[#9ba49e]">Try another filter or check back later.</p></div>
                    : <div className={styles.queueList}>
                <AnimatePresence initial={false}>
                {visible.map((row, index) => <motion.button animate={{ opacity: 1, y: 0 }} aria-pressed={selected?.id === row.id} className={`${styles.requestRow} ${selected?.id === row.id ? styles.requestRowSelected : ""}`} exit={reduceMotion ? undefined : { opacity: 0, y: -4 }} initial={{ opacity: 0, y: 7 }} key={row.id} layout={!reduceMotion} onClick={() => { setSelected(row); setRemarks(""); }} transition={{ delay: reduceMotion ? 0 : Math.min(index, 4) * 0.025, duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }} type="button" whileHover={reduceMotion ? undefined : { x: 2 }} whileTap={reduceMotion ? undefined : { scale: 0.995 }}>
                  <span aria-hidden="true" className={styles.requestRowIcon}><Files size={15}/></span>
                  <span className={styles.requestRowContent}>
                    <span className="flex flex-wrap items-center gap-2"><span className={styles.requestRowTitle}>{row.resident?.fullName ?? "Resident"}</span><span className={`${styles.statusBadge} ${statusClass[row.status] ?? ""}`}>{requestStatusLabels[row.status]}</span></span>
                    <span className={styles.requestRowMeta}>{titles[row.type] ?? row.type} · {row.referenceNo}</span>
                    <span className={styles.requestRowMeta}>{new Date(row.submittedAt).toLocaleDateString("en-PH")}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="mt-2 shrink-0 text-slate-400" size={14}/>
                </motion.button>)}
                </AnimatePresence>
              </div>}
          {!loading && totalCount > 0 && <div className="flex items-center justify-between gap-2 border-t border-[#edf0ed] px-4 py-3">
            <p className="text-[10px] text-[#89938c]">Showing {rows.length} of {totalCount}</p>
            {nextPage !== null && <button aria-busy={loadingMore} className="button-secondary min-h-[32px] text-[10px]" disabled={loadingMore} onClick={() => void loadMore()} type="button">{loadingMore ? <LoaderCircle className="animate-spin" size={13}/> : null} Load more</button>}
          </div>}
        </section>

        <section aria-labelledby="selected-request-title" className={`card overflow-hidden ${styles.panel}`}>
          {selected ? <>
            <div className={styles.panelHeader}>
              <div><p className={styles.kicker}>REQUEST DETAILS</p><h2 className={styles.panelTitle} id="selected-request-title">{titles[selected.type] ?? selected.type}</h2><p className={styles.panelHint}>{selected.referenceNo}</p></div><span className={`${styles.statusBadge} ${statusClass[selected.status] ?? ""}`}>{requestStatusLabels[selected.status]}</span>
            </div>
            <div className={`${styles.detailContent} space-y-4`}>
              <div className="flex items-start gap-2"><UserRound className="mt-0.5 shrink-0 text-[#75917f]" size={14}/><div><p className="text-[11px] font-semibold text-[#425348]">{selected.resident?.fullName ?? "Resident"}</p><p className="mt-0.5 break-all text-[10px] text-[#8c978f]">{selected.resident?.email}</p></div></div>
              <div className={styles.detailPair}>
                <div><p className="text-[9px] uppercase tracking-wide text-[#9aa49d]">Address</p><p className="mt-1 text-[10px] leading-4 text-[#57665c]">{selected.resident?.address ?? "—"}</p></div>
                <div><p className="text-[9px] uppercase tracking-wide text-[#9aa49d]">Contact</p><p className="mt-1 text-[10px] text-[#57665c]">{selected.resident?.phone ?? "—"}</p><p className="mt-1 text-[9px] text-[#9aa49d]">DOB · {selected.resident?.dateOfBirth ?? "—"}</p></div>
              </div>
              <div className="rounded-lg bg-[#f7f9f6] p-3"><p className="text-[9px] font-bold uppercase tracking-wide text-[#9aa49d]">Stated purpose</p><p className="mt-1.5 text-[11px] leading-5 text-[#506056]">{selected.purpose}</p></div>
              <div>
                <p className="mb-2 text-[10px] font-semibold text-[#68756d]">Supporting requirements</p>
                {selected.uploads.length === 0 ? <p className="text-[10px] text-[#9aa49d]">No files attached.</p> : <>
                  <p className="mb-2 rounded-md border border-[#f1e4c4] bg-[#fffaf0] px-2.5 py-2 text-[9px] leading-4 text-[#795f2e]">Uploads are type- and size-checked but not malware-scanned. Open only expected documents.</p>
                  <div className="space-y-1.5">{selected.uploads.map((file) => {
                    const available = ["CLEAN", "COMPLETE"].includes(file.status);
                    const badgeStyle = file.status === "CLEAN" ? "bg-[#e8f3ec] text-[#38704e]" : "bg-[#fff1d9] text-[#896838]";
                    const badgeText = file.status === "CLEAN" ? "SCANNED" : available ? "NOT SCANNED" : "NOT AVAILABLE";
                    return <a aria-disabled={!available} className={`flex items-center justify-between rounded-md border border-[#edf0ed] px-2.5 py-2 text-[10px] text-[#58675d] ${available ? "hover:bg-[#f8faf7]" : "pointer-events-none opacity-60"}`} href={available ? `/api/v1/uploads/${file.id}/download` : undefined} key={file.id}><span className="min-w-0 truncate">{file.fileName}<span className={`ml-2 rounded px-1 py-0.5 text-[8px] font-semibold ${badgeStyle}`}>{badgeText}</span></span><ArrowDownToLine className="ml-2 shrink-0 text-[#789181]" size={13}/></a>;
                  })}</div>
                </>}
              </div>
              {selected.remarks && <div className="rounded-lg bg-[#fff8ed] p-3 text-[10px] text-[#896838]">Staff remarks: {selected.remarks}</div>}
              {["PENDING", "IN_REVIEW"].includes(selected.status) && <>
                <label className="block text-[10px] font-semibold text-[#68756d]">Review note <span className="font-normal text-[#9aa49d]">(required if declining, max 1,000 characters)</span><textarea className="field mt-1.5 min-h-[66px] resize-y text-[11px]" maxLength={1000} onChange={(event) => setRemarks(event.target.value)} placeholder="Add a note for the resident…" value={remarks}/></label>
                <div className="grid grid-cols-2 gap-2">
                  {selected.status === "PENDING" && <button aria-busy={busy} className="button-secondary min-h-[36px] text-[10px]" disabled={busy} onClick={() => void process("review")} type="button">{busy ? <LoaderCircle className="animate-spin" size={13}/> : <Search size={13}/>} Start review</button>}
                  <button className="button-danger min-h-[36px] text-[10px]" disabled={busy || remarks.trim().length < 3} onClick={() => void process("reject")} type="button"><X size={13}/> Decline</button>
                  <button aria-busy={busy} className="button-primary col-span-2 min-h-[37px] text-[10px]" disabled={busy} onClick={() => void process("issue")} type="button">{busy ? <LoaderCircle className="animate-spin" size={14}/> : <ShieldCheck size={14}/>} Approve & issue with QR</button>
                </div>
              </>}
              {selected.status === "ISSUED" && <div className="flex items-center gap-2 rounded-lg bg-[#eff7ef] p-3 text-[10px] text-[#42764f]"><FileCheck2 size={15}/> Digitally verifiable certificate issued.</div>}
            </div>
          </> : <div className="flex min-h-[280px] flex-col items-center justify-center px-5 text-center"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f0f4ef] text-[#799481]"><Files size={18}/></span><p className="mt-3 text-[12px] font-semibold text-[#526057]">Select a request to review</p><p className="mt-1 max-w-[210px] text-[10px] leading-4 text-[#9ba49e]">Resident details and supporting documents will appear here.</p></div>}
        </section>
      </div>}
      <p className="mt-5 flex items-center gap-1.5 text-[10px] text-[#a1aaa3]"><ShieldCheck size={12}/> All staff actions are recorded in the system audit log.</p>
    </div>);
}
