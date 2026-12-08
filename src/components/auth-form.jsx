"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Suspense, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { readJsonResponse } from "@/lib/client-response";
const inputClass = "field";
const labelClass = "mb-1.5 block text-[12px] font-semibold text-[#4d5b53]";
function AuthFormContent({ mode }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
    const [registrationPending, setRegistrationPending] = useState(false);
    const [step, setStep] = useState(1);
    const reduceMotion = useReducedMotion();
    const [form, setForm] = useState({
        email: "", password: "", firstName: "", middleName: "", lastName: "", suffix: "",
        dateOfBirth: "", street: "", purokSitio: "", barangay: "",
        cityMunicipality: "", province: "", postalCode: "", phone: "", civilStatus: "Single", gender: "",
    });
    const isRegister = mode === "register";
    const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const safeNext = searchParams.get("next");
    let nextPath = "/";
    if (safeNext && safeNext.startsWith("/") && !safeNext.startsWith("//") && !safeNext.includes("\\")) {
        try {
            const destination = new URL(safeNext, "https://konek.invalid");
            if (destination.origin === "https://konek.invalid") {
                nextPath = `${destination.pathname}${destination.search}${destination.hash}`;
            }
        }
        catch {
            nextPath = "/";
        }
    }
    async function submit(event) {
        event.preventDefault();
        setError("");
        if (isRegister && step === 1) {
            setStep(2);
            return;
        }
        setBusy(true);
        try {
            const response = await fetch(`/api/v1/auth/${mode}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(isRegister ? { ...form, privacyAcknowledged } : { email: form.email, password: form.password }),
            });
            const result = await readJsonResponse(response, "We could not complete that request. Please try again.");
            if (!response.ok)
                throw new Error(result.error ?? "We could not complete that request.");
            if (isRegister && result.pendingApproval) {
                setRegistrationPending(true);
                return;
            }
            const destination = result.role === "ADMIN" ? "/admin"
                : result.role === "STAFF" ? "/staff"
                    : nextPath;
            router.replace(destination);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "A connection error occurred. Please try again.");
        }
        finally {
            setBusy(false);
        }
    }
    return (<main className="auth-page">
      <motion.section animate={{ opacity: 1, y: 0, scale: 1 }} className="auth-panel" initial={{ opacity: 0, y: 12, scale: 0.985 }} transition={{ duration: reduceMotion ? 0 : 0.36, ease: [0.22, 1, 0.36, 1] }}>
        <Link className="mb-7 flex items-center gap-2.5" href="/login">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#145b43] text-sm font-semibold text-white">k.</span>
          <span className="text-[14px] font-semibold text-[#253a30]">konek<span className="font-normal">barangay</span></span>
        </Link>
        <motion.div animate={{ opacity: 1, y: 0 }} className="mb-6" initial={{ opacity: 0, y: 8 }} key={`${mode}-${isRegister ? step : "login"}`} transition={{ delay: reduceMotion ? 0 : 0.06, duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}>
            <p className="eyebrow">{isRegister ? `Create your account · Step ${step} of 2` : "Welcome back"}</p>
            <h2 className="mt-2 text-[29px] font-semibold tracking-[-.035em] text-[#23362d]">
              {isRegister ? (step === 1 ? "Let’s get you set up." : "Finish your resident profile.") : "Sign in to continue."}
            </h2>
            <p className="mt-2 text-[13px] leading-6 text-[#818b85]">
              {isRegister
            ? step === 1
                ? "Access secure, convenient barangay services online."
                : "Add your personal details and local address so barangay documents can be prepared accurately. Review the privacy notice below."
            : "Manage your requests and documents in one place."}
            </p>
        </motion.div>
        <AnimatePresence initial={false} mode="wait">
        {registrationPending ? (<motion.div animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-[#d9e9db] bg-[#f0f7f0] p-5 text-center" exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} initial={{ opacity: 0, y: 8 }} key="registration-submitted" transition={{ duration: reduceMotion ? 0 : 0.2 }}>
            <ShieldCheck className="mx-auto text-[#4c805a]" size={24}/>
            <h3 className="mt-3 text-[15px] font-semibold text-[#304238]">Account submitted for review</h3>
            <p className="mt-2 text-[12px] leading-5 text-[#68766d]">Authorized barangay staff must review and activate your resident account before you can sign in.</p>
            <Link className="button-primary mt-4" href="/login">Return to sign in</Link>
          </motion.div>) : <motion.form animate={{ opacity: 1, y: 0 }} className="space-y-4" exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} initial={{ opacity: 0, y: 8 }} key={`auth-form-${mode}-${step}`} onSubmit={submit} transition={{ duration: reduceMotion ? 0 : 0.2 }}>
            {isRegister && step === 2 && (<>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>First Name:<input autoComplete="given-name" className={`${inputClass} mt-1.5`} onChange={(event) => update("firstName", event.target.value)} required value={form.firstName}/></label>
                  <label className={labelClass}>Last Name:<input autoComplete="family-name" className={`${inputClass} mt-1.5`} onChange={(event) => update("lastName", event.target.value)} required value={form.lastName}/></label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Middle Name: <span className="font-normal text-[#8b968f]">(optional)</span><input autoComplete="additional-name" className={`${inputClass} mt-1.5`} onChange={(event) => update("middleName", event.target.value)} value={form.middleName}/></label>
                  <label className={labelClass}>Suffix <span className="font-normal text-[#8b968f]">(optional; choose or type your own)</span><input autoComplete="honorific-suffix" className={`${inputClass} mt-1.5`} list="resident-suffix-options" maxLength={20} onChange={(event) => update("suffix", event.target.value)} value={form.suffix}/><datalist id="resident-suffix-options">{["Jr.", "Sr.", "II", "III", "IV", "V"].map((suffix) => <option key={suffix} value={suffix}/>)}</datalist></label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Date of birth<input className={`${inputClass} mt-1.5`} onChange={(event) => update("dateOfBirth", event.target.value)} required type="date" value={form.dateOfBirth}/></label>
                  <label className={labelClass}>Civil status<select className={`${inputClass} mt-1.5`} onChange={(event) => update("civilStatus", event.target.value)} value={form.civilStatus}>
                    {["Single", "Married", "Widowed", "Separated"].map((value) => <option key={value}>{value}</option>)}
                  </select></label>
                  <label className={labelClass}>Gender<select className={`${inputClass} mt-1.5`} onChange={(event) => update("gender", event.target.value)} required value={form.gender}>
                    <option disabled value="">Select gender</option>
                    {["Male", "Female"].map((value) => <option key={value}>{value}</option>)}
                  </select></label>
                </div>
                <fieldset className="space-y-3 rounded-xl border border-[#e8ede8] p-3.5">
                  <legend className="px-1 text-[12px] font-semibold text-[#4d5b53]">Address</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelClass}>Purok / Sitio:<input className={`${inputClass} mt-1.5`} onChange={(event) => update("purokSitio", event.target.value)} required value={form.purokSitio}/></label>
                    <label className={labelClass}>Street <span className="font-normal text-[#8b968f]">(optional)</span>:<input autoComplete="address-line1" className={`${inputClass} mt-1.5`} onChange={(event) => update("street", event.target.value)} value={form.street}/></label>
                  </div>
                </fieldset>
                <label className={labelClass}>Mobile number<input autoComplete="tel" className={`${inputClass} mt-1.5`} inputMode="numeric" maxLength={11} onChange={(event) => update("phone", event.target.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="09XXXXXXXXX" required type="tel" value={form.phone}/></label>
                <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-5 text-[#69766e]">
                  <input checked={privacyAcknowledged} className="mt-1 accent-[#145b43]" onChange={(event) => setPrivacyAcknowledged(event.target.checked)} required type="checkbox"/>
                  <span>I have read the <Link className="font-semibold text-[#145b43] underline" href="/privacy" rel="noopener noreferrer" target="_blank">Barangay Privacy Notice</Link> and understand how my information will be used.</span>
                </label>
              </>)}
            {(!isRegister || step === 1) && (<>
                <label className={labelClass}>Email address<input autoComplete="email" className={`${inputClass} mt-1.5`} onChange={(event) => update("email", event.target.value)} placeholder="you@example.com" required type="email" value={form.email}/></label>
                <label className={labelClass}>Password
                  <span className="relative mt-1.5 block">
                    <input autoComplete={isRegister ? "new-password" : "current-password"} className={`${inputClass} pr-11`} maxLength={isRegister ? 128 : undefined} minLength={isRegister ? 12 : undefined} onChange={(event) => update("password", event.target.value)} placeholder={isRegister ? "At least 12 characters" : "Enter your password"} required type={showPassword ? "text" : "password"} value={form.password}/>
                    <button aria-label={showPassword ? "Hide password" : "Show password"} className="button-icon absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#909a94]" onClick={() => setShowPassword(!showPassword)} type="button">
                      {showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}
                    </button>
                  </span>
                </label>
                {isRegister && step === 1 && <p className="-mt-2 text-[11px] text-[#909a94]">Use 12 or more characters to protect your account.</p>}
              </>)}
            {error && <p aria-live="polite" className="rounded-lg border border-[#f0d5d0] bg-[#fff6f4] px-3 py-2.5 text-[12px] text-[#a14d3d]">{error}</p>}
            <Button aria-busy={busy} className="mt-2 w-full" disabled={busy} type="submit">
              {busy ? "Please wait…" : isRegister && step === 1 ? <>Continue to profile <ArrowRight size={15}/></> : isRegister ? <>Create account <Check size={15}/></> : <>Sign in <ArrowRight size={15}/></>}
            </Button>
            {isRegister && step === 2 && (<button className="button-secondary w-full" onClick={() => setStep(1)} type="button"><ArrowLeft size={14}/> Back to account details</button>)}
        </motion.form>}
        </AnimatePresence>
        {!registrationPending && <p className="mt-6 text-center text-[12px] text-[#7b867f]">
            {isRegister ? "Already registered?" : "New to the resident portal?"}{" "}
            <Link className="font-semibold text-[#145b43] hover:underline" href={isRegister ? "/login" : "/register"}>
              {isRegister ? "Sign in" : "Create an account"}
            </Link>
        </p>}
        <p className="mt-7 flex items-center justify-center gap-1.5 text-[10px] text-[#9aa39d]"><ShieldCheck size={13}/> Your personal information is protected and encrypted.</p>
      </motion.section>
    </main>);
}
export function AuthForm({ mode }) {
    return <Suspense><AuthFormContent mode={mode}/></Suspense>;
}
