import Link from "next/link";
import { UserRole } from "@prisma/client";
import { ArrowLeft, Landmark, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { AdministratorAccountManager } from "@/components/administrator-account-manager";
import { AdministratorAccountEntrance } from "@/components/administrator-account-entrance";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/auth";
import { getAdministratorDisplayName } from "@/lib/admin-display-name";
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
    const fullName = await getAdministratorDisplayName(session);
    return (<AppShell role={session.role} fullName={fullName}>
      <AdministratorAccountEntrance className="mx-auto max-w-[860px]">
        <Link className="inline-flex min-h-10 items-center gap-2 text-[12px] font-semibold text-[#557760] hover:text-[#174f38]" href="/admin/staff">
          <ArrowLeft size={15}/> Staff accounts
        </Link>

        <header className="mt-6">
          <p className="eyebrow">PRIVILEGED ACCESS</p>
          <h1 className="mt-2 text-[30px] font-semibold tracking-[-.04em] text-[#24372e] sm:text-[36px]">Administrator accounts</h1>
          <p className="mt-2 max-w-[650px] text-[14px] leading-6 text-[#748178]">
            Administrator access is reserved for authorized officials who oversee staff, barangay settings, resident profiles, and activity review.
          </p>
        </header>

        <AdministratorAccountManager currentAdminId={session.userId}/>

        <section aria-labelledby="admin-responsibilities-title" className="card mt-5 p-5">
          <div className="flex items-center gap-2">
            <Landmark aria-hidden="true" className="text-[#688672]" size={16}/>
            <h2 className="text-[13px] font-semibold text-[#405247]" id="admin-responsibilities-title">Administrator responsibilities</h2>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {accessResponsibilities.map((responsibility) => (<li className="flex items-start gap-2 text-[11px] leading-5 text-[#718077]" key={responsibility}>
                <ShieldCheck aria-hidden="true" className="mt-1 shrink-0 text-[#70917a]" size={13}/>
                {responsibility}
              </li>))}
          </ul>
        </section>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="button-secondary" href="/admin/staff">Return to staff accounts</Link>
          <Link className="button-primary" href="/admin">Administration overview</Link>
        </div>
      </AdministratorAccountEntrance>
    </AppShell>);
}
