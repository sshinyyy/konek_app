"use client";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import {
    BadgeCheck,
    Check,
    CheckCircle2,
    Clock3,
    FileCheck2,
    FileText,
    LoaderCircle,
    LockKeyhole,
    ShieldAlert,
    ShieldCheck,
    Upload,
} from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { getSupportingFileIssue, getSupportingFileMimeType } from "@/lib/supporting-file-validation";

const statusDetails = {
    PENDING: {
        title: "Your application is being reviewed",
        description: "Barangay staff are checking your resident information. You can follow the progress here.",
        icon: Clock3,
        label: "In review",
        cardStyle: "border-[#eadfbd] from-white to-[#fffaf0]",
        iconStyle: "bg-[#fbf2da] text-[#9a7431]",
        badgeStyle: "bg-[#fff4d8] text-[#89672a]",
        accentStyle: "bg-[#b88b3b]",
    },
    APPROVED: {
        title: "Your application is approved",
        description: "Your resident account is active. Sign in to access barangay services.",
        icon: BadgeCheck,
        label: "Approved",
        cardStyle: "border-[#cfe1d1] from-white to-[#f2f8f1]",
        iconStyle: "bg-[#e7f2e7] text-[#4c805a]",
        badgeStyle: "bg-[#e8f3e8] text-[#477551]",
        accentStyle: "bg-[#5a8b61]",
    },
    DECLINED: {
        title: "Your application was declined",
        description: "Review the staff message below. Contact the barangay office if you need help.",
        icon: ShieldAlert,
        label: "Action needed",
        cardStyle: "border-[#efd6d0] from-white to-[#fff6f4]",
        iconStyle: "bg-[#fbe9e5] text-[#a14d3d]",
        badgeStyle: "bg-[#fff0ec] text-[#a14d3d]",
        accentStyle: "bg-[#aa5a49]",
    },
};

const reviewSteps = [
    { title: "Submitted", detail: "Details received" },
    { title: "Staff review", detail: "Checking your information" },
    { title: "Decision", detail: "Application outcome" },
];

function formatDate(value) {
    return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function proofStatus(proof) {
    if (proof.status === "COMPLETE") {
        return { label: "Uploaded · not malware-scanned", style: "bg-[#fff5dd] text-[#896838]" };
    }
    if (proof.status === "CLEAN") {
        return { label: "Previously security-scanned", style: "bg-[#e8f3ec] text-[#38704e]" };
    }
    if (proof.status === "REJECTED") {
        return { label: "Invalid file", style: "bg-[#fff1ee] text-[#a14d3d]" };
    }
    if (proof.status === "PENDING" && Date.now() - new Date(proof.createdAt).getTime() >= 120_000) {
        return { label: "Upload may be unfinished", style: "bg-[#fff1ee] text-[#a14d3d]" };
    }
    return { label: "Finishing upload", style: "bg-[#fff5dd] text-[#896838]" };
}

function canRetryProofCheck(proof) {
    return proof.status === "PENDING" && Date.now() - new Date(proof.createdAt).getTime() >= 120_000;
}

export function ResidentApplicationStatus({ initialStatus }) {
    const [application, setApplication] = useState(initialStatus);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [retryingProofId, setRetryingProofId] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [proofs, setProofs] = useState([]);
    const [fileInputKey, setFileInputKey] = useState(0);
    const [lastChecked, setLastChecked] = useState(null);
    const reduceMotion = useReducedMotion();

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch("/api/v1/application-status", { cache: "no-store" });
            const result = await readJsonResponse(response, "Your application status could not be loaded.");
            if (!response.ok) {
                throw new Error(result.error ?? "Your application status could not be loaded.");
            }
            setApplication(result);
            setProofs(result.proofs ?? []);
            setLastChecked(new Date());
            setError("");
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "Your application status could not be loaded.");
        }
        finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initialTimer = window.setTimeout(() => void refresh(), 0);
        const timer = window.setInterval(() => void refresh(), 30_000);
        return () => {
            window.clearTimeout(initialTimer);
            window.clearInterval(timer);
        };
    }, [refresh]);

    async function uploadProof(event) {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }
        const issue = getSupportingFileIssue(file);
        if (issue) {
            setError(issue);
            setFileInputKey((key) => key + 1);
            return;
        }
        const mimeType = getSupportingFileMimeType(file);
        if (!mimeType) {
            setError("Choose a PDF, JPG, PNG, or WebP file.");
            setFileInputKey((key) => key + 1);
            return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const signedResponse = await fetch("/api/v1/application-status/proofs", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ fileName: file.name, mimeType, sizeBytes: file.size }),
            });
            const signed = await readJsonResponse(signedResponse, "The proof upload could not be prepared.");
            if (!signedResponse.ok) {
                throw new Error(signed.error ?? "The proof upload could not be prepared.");
            }
            const uploadResponse = await fetch(signed.uploadUrl, {
                method: "PUT",
                headers: { "Content-Type": mimeType },
                body: file,
            });
            if (!uploadResponse.ok) {
                throw new Error(`Could not upload ${file.name}.`);
            }
            const completeResponse = await fetch(`/api/v1/application-status/proofs/${signed.id}/complete`, { method: "POST" });
            const completed = await readJsonResponse(completeResponse, "The proof file could not be verified.");
            if (!completeResponse.ok) {
                throw new Error(completed.error ?? "The proof file could not be verified.");
            }
            setNotice("Your proof was uploaded and passed the security checks.");
            setFileInputKey((key) => key + 1);
            await refresh();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "The proof file could not be uploaded.");
        }
        finally {
            setBusy(false);
        }
    }

    async function retryProofCheck(proof) {
        setRetryingProofId(proof.id);
        setError("");
        setNotice("");
        let retryError = "";
        try {
            const response = await fetch(`/api/v1/application-status/proofs/${proof.id}/complete`, { method: "POST" });
            const result = await readJsonResponse(response, "The proof file could not be checked.");
            if (!response.ok) {
                throw new Error(result.error ?? "The proof file could not be checked.");
            }
            setNotice("The security check completed.");
        }
        catch (reason) {
            retryError = reason instanceof Error ? reason.message : "The proof file could not be checked.";
        }
        finally {
            setRetryingProofId(null);
            await refresh();
            if (retryError) {
                setError(retryError);
            }
        }
    }

    const status = statusDetails[application.status] ?? statusDetails.PENDING;
    const StatusIcon = status.icon;
    const activeProofCount = proofs.filter((proof) => proof.status !== "REJECTED").length;
    const completedStages = application.status === "PENDING" ? 1 : 3;

    return (<main className="relative min-h-screen overflow-hidden bg-[#f5f8f4] px-4 py-6 sm:px-6 sm:py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-36 -top-32 h-80 w-80 rounded-full bg-[#dcebdd]/55 blur-3xl"/>
        <div className="absolute -right-36 top-64 h-96 w-96 rounded-full bg-[#e8ead7]/55 blur-3xl"/>
      </div>
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="relative mx-auto max-w-[860px]"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        transition={{ duration: reduceMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
      >
        <header className="mb-9 flex items-center justify-between gap-4">
          <Link className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-offset-4" href="/login">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#145b43] text-[16px] font-semibold text-white shadow-[0_6px_16px_rgba(20,91,67,0.18)]">k.</span>
            <span className="text-[15px] font-semibold tracking-[-.02em] text-[#253a30]">konek<span className="font-normal text-[#66756b]">barangay</span></span>
          </Link>
          <span className="hidden items-center gap-2 rounded-full border border-[#e1e9e1] bg-white/80 px-3 py-1.5 text-[10px] font-medium text-[#718078] shadow-sm sm:inline-flex">
            <ShieldCheck aria-hidden="true" className="text-[#56806a]" size={13}/>
            BANONONG RESIDENT PORTAL
          </span>
        </header>

        <div className="mb-6">
          <p className="eyebrow">RESIDENT APPLICATION</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[30px] font-semibold tracking-[-.045em] text-[#23362d] sm:text-[34px]">Application status</h1>
              <p className="mt-1.5 max-w-[570px] text-[13px] leading-6 text-[#748078]">Track your review and see updates from Barangay Banonong in one place.</p>
            </div>
            <span className={`mb-1 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-semibold ${status.badgeStyle}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status.accentStyle} ${application.status === "PENDING" && !reduceMotion ? "animate-pulse" : ""}`}/>
              {status.label}
            </span>
          </div>
        </div>

        <motion.section
          animate={{ opacity: 1, y: 0 }}
          aria-live="polite"
          className={`relative overflow-hidden rounded-[22px] border bg-gradient-to-br p-5 shadow-[0_16px_44px_rgba(28,58,40,0.06)] sm:p-7 ${status.cardStyle}`}
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          key={application.status}
          transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={`absolute inset-x-0 top-0 h-[3px] ${status.accentStyle}`}/>
          <div className="flex items-start gap-4 sm:gap-5">
            <motion.span
              animate={application.status === "PENDING" && !reduceMotion ? { scale: [1, 1.045, 1] } : { scale: 1 }}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${status.iconStyle} sm:h-[54px] sm:w-[54px]`}
              transition={{ duration: 2.4, repeat: application.status === "PENDING" && !reduceMotion ? Infinity : 0, ease: "easeInOut" }}
            >
              <StatusIcon aria-hidden="true" size={23}/>
            </motion.span>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 className="text-[17px] font-semibold leading-6 tracking-[-.02em] text-[#304238] sm:text-[19px]">{status.title}</h2>
              <p className="mt-1.5 max-w-[610px] text-[12px] leading-5 text-[#6f7d73]">{status.description}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-[10px] text-[#849087]">
                <Clock3 aria-hidden="true" size={12}/>
                Submitted {formatDate(application.createdAt)}
              </p>
            </div>
          </div>

          <ol aria-label="Application review progress" className="mt-6 grid gap-2 border-t border-[#e9ede6] pt-5 sm:grid-cols-3 sm:gap-3">
            {reviewSteps.map((step, index) => {
                const complete = index < completedStages;
                const declinedStep = application.status === "DECLINED" && index === 2;
                const current = application.status === "PENDING" && index === 1;
                const markerStyle = declinedStep
                    ? "bg-[#fff0ec] text-[#a14d3d]"
                    : complete
                        ? "bg-[#e8f3e8] text-[#477551]"
                        : current
                            ? "bg-[#fff4d8] text-[#89672a]"
                            : "bg-[#f0f3ef] text-[#9aa49c]";
                return (<motion.li
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 sm:items-start sm:px-2.5"
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  key={step.title}
                  transition={{ delay: reduceMotion ? 0 : index * 0.055, duration: reduceMotion ? 0 : 0.2 }}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${markerStyle}`}>
                    {complete && !declinedStep ? <Check size={14}/> : index + 1}
                  </span>
                  <span>
                    <span className={`block text-[10px] font-semibold ${complete || current ? "text-[#425449]" : "text-[#98a199]"}`}>{step.title}</span>
                    <span className="mt-0.5 block text-[9px] leading-4 text-[#89948c]">
                      {declinedStep ? "Review the staff message" : current ? "Your application is being checked" : step.detail}
                    </span>
                  </span>
                </motion.li>);
            })}
          </ol>

          <AnimatePresence initial={false}>
            {application.reviewMessage && <motion.div
              animate={{ opacity: 1, height: "auto", y: 0 }}
              className="mt-3 overflow-hidden"
              exit={reduceMotion ? undefined : { opacity: 0, height: 0, y: -4 }}
              initial={reduceMotion ? false : { opacity: 0, height: 0, y: -4 }}
              transition={{ duration: reduceMotion ? 0 : 0.22 }}
            >
              <div className="rounded-xl border border-[#e7e7dc] bg-white/80 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#718078]">Message from barangay staff</p>
                <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-5 text-[#435248]">{application.reviewMessage}</p>
              </div>
            </motion.div>}
          </AnimatePresence>

          {application.status === "APPROVED" && <Link className="button-primary mt-5 min-h-[40px] w-fit" href="/login">
            Continue to sign in <CheckCircle2 size={15}/>
          </Link>}
        </motion.section>

        <div className={`mt-4 grid gap-4 ${application.status === "PENDING" ? "md:grid-cols-[minmax(0,1fr)_250px]" : "md:grid-cols-2"}`}>
          {application.status === "PENDING" ? <motion.section
            animate={{ opacity: 1, y: 0 }}
            aria-labelledby="proof-upload-title"
            className="rounded-[20px] border border-[#e1e9e1] bg-white p-5 shadow-[0_8px_24px_rgba(28,58,40,0.035)] sm:p-6"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            transition={{ delay: reduceMotion ? 0 : 0.08, duration: reduceMotion ? 0 : 0.28 }}
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf4ee] text-[#57806a]"><FileCheck2 size={18}/></span>
              <div>
                <h2 className="text-[14px] font-semibold tracking-[-.01em] text-[#394a40]" id="proof-upload-title">Support your application</h2>
                <p className="mt-1 text-[11px] leading-5 text-[#7d8981]">Upload optional proof of Banonong residency if it helps staff confirm your address.</p>
              </div>
            </div>

            <motion.label
              className={`mt-4 flex min-h-[74px] cursor-pointer items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 transition-colors ${busy || activeProofCount >= 5 ? "border-[#e4e9e4] bg-[#fafbf9]" : "border-[#cbd9ce] bg-[#f8fbf8] hover:border-[#8eaa96] hover:bg-[#f3f8f3]"}`}
              whileHover={reduceMotion || busy || activeProofCount >= 5 ? undefined : { y: -1 }}
              whileTap={reduceMotion || busy || activeProofCount >= 5 ? undefined : { scale: 0.995 }}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#60836e] shadow-sm">
                {busy ? <LoaderCircle className="animate-spin" size={16}/> : <Upload size={16}/>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-[#46564b]">{busy ? "Uploading your file…" : activeProofCount >= 5 ? "Upload limit reached" : "Choose a supporting document"}</span>
                <span className="mt-0.5 block text-[9px] leading-4 text-[#87928a]">PDF, JPG, PNG, or WebP · up to 10 MB</span>
              </span>
              <FileText aria-hidden="true" className="shrink-0 text-[#9aa69c]" size={16}/>
              <input
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy || activeProofCount >= 5}
                key={fileInputKey}
                onChange={(event) => void uploadProof(event)}
                type="file"
              />
            </motion.label>
            <p className="mt-2 flex items-center gap-1.5 text-[9px] leading-4 text-[#8b968e]">
              <LockKeyhole aria-hidden="true" size={11}/>
              File type and size are checked; files are not malware-scanned. Upload documents you trust.
            </p>

            {proofs.length > 0 && <div className="mt-4 border-t border-[#edf0ed] pt-3">
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[.1em] text-[#8a958d]">Your uploaded documents</p>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {proofs.map((proof) => {
                    const state = proofStatus(proof);
                    const retryAvailable = canRetryProofCheck(proof);
                    return (<motion.li
                      animate={{ opacity: 1, x: 0 }}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#f8faf7] px-3 py-2.5"
                      exit={reduceMotion ? undefined : { opacity: 0, x: -8 }}
                      initial={reduceMotion ? false : { opacity: 0, x: 8 }}
                      key={proof.id}
                      layout={!reduceMotion}
                      transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    >
                      <span className="min-w-0 truncate text-[10px] font-medium text-[#46564b]">{proof.fileName}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={`rounded-full px-2 py-1 text-[8px] font-semibold ${state.style}`}>{state.label}</span>
                        {retryAvailable && <button className="font-semibold text-[#145b43] underline disabled:opacity-50" disabled={retryingProofId !== null} onClick={() => void retryProofCheck(proof)} type="button">
                          {retryingProofId === proof.id ? "Retrying…" : "Retry upload"}
                        </button>}
                      </span>
                    </motion.li>);
                  })}
                </AnimatePresence>
              </ul>
            </div>}
          </motion.section> : <motion.section
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[20px] border border-[#e1e9e1] bg-white p-5 shadow-[0_8px_24px_rgba(28,58,40,0.035)] sm:p-6"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            transition={{ delay: reduceMotion ? 0 : 0.08, duration: reduceMotion ? 0 : 0.28 }}
          >
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${status.iconStyle}`}><StatusIcon size={18}/></span>
            <h2 className="mt-3 text-[14px] font-semibold text-[#394a40]">{application.status === "APPROVED" ? "You’re ready to sign in" : "Need help with your application?"}</h2>
            <p className="mt-1.5 text-[11px] leading-5 text-[#7d8981]">{application.status === "APPROVED" ? "Use the email and password you registered with to continue to the resident portal." : "If you have questions about the review decision, contact the Barangay Banonong office."}</p>
          </motion.section>}

          <motion.aside
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[20px] border border-[#e1e9e1] bg-[#f9fbf8]/90 p-5 sm:p-6"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            transition={{ delay: reduceMotion ? 0 : 0.13, duration: reduceMotion ? 0 : 0.28 }}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#718078]">What happens next?</p>
            <p className="mt-2 text-[12px] font-semibold text-[#405247]">{application.status === "PENDING" ? "Staff will update your application here." : application.status === "APPROVED" ? "Your resident account is active." : "Your application decision is available above."}</p>
            <p className="mt-1.5 text-[10px] leading-5 text-[#808c83]">
              {application.status === "PENDING"
                  ? "You can leave this page and return later. It checks for status updates automatically."
                  : application.status === "APPROVED"
                      ? "Return to this page any time to review your application outcome."
                      : "Your application information is retained so staff can assist you."}
            </p>
            <div className="mt-4 flex items-center gap-2 border-t border-[#e8ede7] pt-3 text-[9px] text-[#89948c]">
              <ShieldCheck aria-hidden="true" className="text-[#63836e]" size={13}/>
              Your information stays protected.
            </div>
          </motion.aside>
        </div>

        <AnimatePresence initial={false}>
          {error && <motion.p
            animate={{ opacity: 1, y: 0 }}
            aria-live="polite"
            className="mt-4 rounded-xl border border-[#f0d5d0] bg-[#fff6f4] px-4 py-3 text-[11px] text-[#a14d3d]"
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            initial={reduceMotion ? false : { opacity: 0, y: 5 }}
          >{error}</motion.p>}
          {notice && <motion.p
            animate={{ opacity: 1, y: 0 }}
            aria-live="polite"
            className="mt-4 flex items-center gap-2 rounded-xl border border-[#d9e9db] bg-[#f0f7f0] px-4 py-3 text-[11px] text-[#3d754e]"
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            initial={reduceMotion ? false : { opacity: 0, y: 5 }}
          ><Check size={14}/>{notice}</motion.p>}
        </AnimatePresence>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4ebe4] pt-4">
          <Link className="text-[11px] font-semibold text-[#145b43] underline decoration-[#a8c3ae] underline-offset-4 hover:text-[#0b4032]" href="/login">Return to sign in</Link>
          <div className="flex items-center gap-3">
            <span aria-live="polite" className="hidden text-[9px] text-[#9aa39d] sm:inline">
              {lastChecked ? `Checked ${lastChecked.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}` : "Updates automatically"}
            </span>
            <motion.button
              aria-busy={loading}
              className="button-secondary min-h-[36px] px-3 text-[10px]"
              disabled={loading}
              onClick={() => void refresh()}
              type="button"
              whileHover={reduceMotion || loading ? undefined : { y: -1 }}
              whileTap={reduceMotion || loading ? undefined : { scale: 0.98 }}
            >
              {loading ? <LoaderCircle className="animate-spin" size={13}/> : <Clock3 size={13}/>}
              Refresh status
            </motion.button>
          </div>
        </footer>
      </motion.div>
    </main>);
}
