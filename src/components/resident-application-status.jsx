"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Check, Clock3, FileCheck2, LoaderCircle, ShieldAlert, Upload } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { getSupportingFileIssue, getSupportingFileMimeType } from "@/lib/supporting-file-validation";

const statusDetails = {
    PENDING: {
        title: "Application under review",
        description: "Barangay staff are checking your resident information. You can upload optional proof of Banonong residency while you wait.",
        icon: Clock3,
        tone: "amber",
    },
    APPROVED: {
        title: "Your application is approved",
        description: "Your resident account is active. Sign in to access barangay services.",
        icon: BadgeCheck,
        tone: "green",
    },
    DECLINED: {
        title: "Your application was declined",
        description: "Please review the staff message below or contact the barangay office for help.",
        icon: ShieldAlert,
        tone: "red",
    },
};

function formatDate(value) {
    return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

export function ResidentApplicationStatus({ initialStatus }) {
    const [application, setApplication] = useState(initialStatus);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [proofs, setProofs] = useState([]);
    const [fileInputKey, setFileInputKey] = useState(0);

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

    const status = statusDetails[application.status] ?? statusDetails.PENDING;
    const StatusIcon = status.icon;
    const activeProofCount = proofs.filter((proof) => proof.status !== "REJECTED").length;
    return (<main className="min-h-screen bg-[#f6f8f5] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-[680px]">
        <Link className="mb-7 inline-flex items-center gap-2.5" href="/login">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#145b43] text-sm font-semibold text-white">k.</span>
          <span className="text-[14px] font-semibold text-[#253a30]">konek<span className="font-normal">barangay</span></span>
        </Link>
        <p className="eyebrow">RESIDENT APPLICATION</p>
        <h1 className="mt-2 text-[29px] font-semibold tracking-[-.035em] text-[#23362d]">Application status</h1>
        <section aria-live="polite" className={`mt-5 rounded-2xl border p-5 sm:p-7 ${status.tone === "green" ? "border-[#cfe1d1] bg-[#eff7ef]" : status.tone === "red" ? "border-[#efd6d0] bg-[#fff6f4]" : "border-[#eadfbd] bg-[#fffaf0]"}`}>
          <StatusIcon aria-hidden="true" className={`mx-auto ${status.tone === "green" ? "text-[#4c805a]" : status.tone === "red" ? "text-[#a14d3d]" : "text-[#9a7431]"}`} size={27}/>
          <h2 className="mt-3 text-center text-[17px] font-semibold text-[#304238]">{status.title}</h2>
          <p className="mx-auto mt-2 max-w-[470px] text-center text-[12px] leading-5 text-[#68766d]">{status.description}</p>
          <p className="mt-4 text-center text-[10px] text-[#87928a]">Submitted {formatDate(application.createdAt)}</p>
          {application.reviewMessage && <div className="mt-5 rounded-xl border border-[#e5ebe4] bg-white/80 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#718078]">Message from barangay staff</p>
            <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-5 text-[#435248]">{application.reviewMessage}</p>
          </div>}
          {application.status === "APPROVED" && <Link className="button-primary mx-auto mt-5 w-fit" href="/login">Continue to sign in <Check size={14}/></Link>}
        </section>

        {application.status === "PENDING" && <section className="card mt-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eff4ef] text-[#60836e]"><FileCheck2 size={17}/></span>
            <div>
              <h2 className="text-[14px] font-semibold text-[#394a40]">Optional proof of Banonong residency</h2>
              <p className="mt-1 text-[11px] leading-5 text-[#7d8981]">If staff need more information, upload a document that supports your local address. PDF, JPG, PNG, or WebP, up to 10 MB. Files are scanned before staff can view them.</p>
            </div>
          </div>
          <label className="button-secondary mt-4 min-h-[38px] w-fit cursor-pointer px-3 text-[10px]">
            {busy ? <LoaderCircle className="animate-spin" size={14}/> : <Upload size={14}/>}
            {busy ? "Uploading and scanning…" : "Choose proof file"}
            <input key={fileInputKey} accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || activeProofCount >= 5} onChange={(event) => void uploadProof(event)} type="file"/>
          </label>
          {activeProofCount >= 5 && <p className="mt-2 text-[10px] text-[#87928a]">You have reached the limit of five supporting files.</p>}
          {proofs.length > 0 && <ul className="mt-4 space-y-2 border-t border-[#edf0ed] pt-3">
            {proofs.map((proof) => <li className="flex items-center justify-between gap-3 rounded-lg bg-[#f8faf7] px-3 py-2.5" key={proof.id}>
              <span className="min-w-0 truncate text-[11px] text-[#46564b]">{proof.fileName}</span>
              <span className={`shrink-0 rounded px-2 py-1 text-[9px] font-semibold ${proof.status === "CLEAN" ? "bg-[#e8f3ec] text-[#38704e]" : proof.status === "REJECTED" ? "bg-[#fff1ee] text-[#a14d3d]" : "bg-[#fff1d9] text-[#896838]"}`}>{proof.status === "CLEAN" ? "Scanned" : proof.status === "REJECTED" ? "Rejected" : "Processing"}</span>
            </li>)}
          </ul>}
        </section>}

        {error && <p aria-live="polite" className="mt-4 rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[11px] text-[#a14d3d]">{error}</p>}
        {notice && <p aria-live="polite" className="mt-4 flex items-center gap-2 rounded-lg border border-[#d9e9db] bg-[#f0f7f0] px-3 py-2.5 text-[11px] text-[#3d754e]"><Check size={14}/>{notice}</p>}
        <div className="mt-5 flex items-center justify-between gap-3">
          <Link className="text-[11px] font-semibold text-[#145b43] underline" href="/login">Return to sign in</Link>
          <button className="button-secondary min-h-[34px] px-3 text-[10px]" disabled={loading} onClick={() => void refresh()} type="button">{loading ? <LoaderCircle className="animate-spin" size={13}/> : <Clock3 size={13}/>} Refresh status</button>
        </div>
        <p className="mt-6 text-center text-[10px] leading-5 text-[#9aa39d]">Status refreshes automatically. Contact the Barangay Banonong office if you need help.</p>
      </div>
    </main>);
}
