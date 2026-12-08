import Link from "next/link";
import { UserRole } from "@prisma/client";
import { ArrowLeft, Landmark, LockKeyhole, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { AdministratorAccountEntrance } from "@/components/administrator-account-entrance";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";
const accessResponsibilities = [
    "Manage barangay settings and certificate details, including the Punong Barangay signatory",
    "Create and manage staff accounts",
    "Review resident profiles, requests, and system activity",
];
export default async function AdministratorAccountPage() {
    const session = await getSession();
    if (!session)
        redirect("/login");
    if (session.role !== UserRole.ADMIN)
        redirect("/");
    return (<AppShell role={session.role} email={session.email} fullName={session.email}>
      <AdministratorAccountEntrance className="mx-auto max-w-[860px]">
        <Link className="inline-flex min-h-10 items-center gap-2 text-[12px] font-semibold text-[#557760] hover:text-[#174f38]" href="/admin/staff">
          <ArrowLeft size={15}/> Staff accounts
        </Link>

        <header className="mt-6">
          <p className="eyebrow">TRUSTED CIVIC ACCESS</p>
          <h1 className="mt-2 text-[30px] font-semibold tracking-[-.04em] text-[#24372e] sm:text-[36px]">Administrator account setup</h1>
          <p className="mt-2 max-w-[650px] text-[14px] leading-6 text-[#748178]">
            For Barangay Banonong, the Administrator role corresponds to Barangay Secretary Ingrid C. Sagapsapan. It manages staff accounts and barangay details, including the Punong Barangay signatory, Hon. Hamilcar F. Tacbaya, and reviews resident profiling records. Barangay Staff means authorized barangay office personnel and assisting Barangay Kagawads who review resident accounts and requests and issue certificates.
          </p>
        </header>

        <section aria-labelledby="setup-status-title" className="card mt-6 overflow-hidden">
          <div className="flex items-start gap-4 border-b border-[#e6ece6] bg-[#fbfcfa] p-5 sm:p-6">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#dce7dc] bg-white text-[#52775f]">
              <LockKeyhole size={20}/>
            </span>
            <div>
              <p className="eyebrow">PROTECTED SETUP</p>
              <h2 className="mt-1 text-[18px] font-semibold text-[#304238]" id="setup-status-title">Additional administrator creation is unavailable</h2>
              <p className="mt-2 text-[12px] leading-5 text-[#748178]">
                There is no approved administrator-invitation or in-app creation flow configured for this system. To protect privileged access, this page does not collect credentials or offer public registration.
              </p>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[1.1fr_.9fr]">
            <div>
              <div className="flex items-center gap-2">
                <Landmark className="text-[#688672]" size={16}/>
                <h3 className="text-[13px] font-semibold text-[#405247]">What to do next</h3>
              </div>
              <p className="mt-2 text-[12px] leading-5 text-[#77847b]">
                Contact the authorized system owner. The first administrator is provisioned through the one-time deployment setup; additional administrator access must be handled through an approved provisioning process.
              </p>
              <p className="mt-3 rounded-lg border border-[#e6ece6] bg-[#f8faf7] px-3 py-2.5 text-[11px] leading-5 text-[#68766d]">
                Never send passwords through email or chat, and do not use resident registration to request administrator access.
              </p>
            </div>

            <div className="rounded-xl border border-[#e5ebe5] bg-white p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="text-[#688672]" size={16}/>
                <h3 className="text-[13px] font-semibold text-[#405247]">Administrator permissions</h3>
              </div>
              <ul className="mt-3 space-y-2.5">
                {accessResponsibilities.map((responsibility) => (<li className="flex items-start gap-2 text-[11px] leading-5 text-[#718077]" key={responsibility}>
                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#70917a]"/>
                    {responsibility}
                  </li>))}
              </ul>
            </div>
          </div>
        </section>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="button-primary" href="/admin/staff">Return to staff accounts</Link>
          <Link className="button-secondary" href="/admin">Go to administration overview</Link>
        </div>
      </AdministratorAccountEntrance>
    </AppShell>);
}
