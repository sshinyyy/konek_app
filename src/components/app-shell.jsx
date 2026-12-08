"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BadgeCheck, ChevronDown, Files, LayoutDashboard, LoaderCircle, LogOut, Menu, Settings2, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export function AppShell({ role, email, fullName, children }) {
    const pathname = usePathname();
    const router = useRouter();
    const [signOutError, setSignOutError] = useState("");
    const [signingOut, setSigningOut] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const shellRef = useRef(null);
    const mobileMenuButtonRef = useRef(null);
    const nav = role === "RESIDENT"
        ? [
            { href: "/", label: "Overview", icon: LayoutDashboard },
            { href: "/requests", label: "Requests", icon: Files },
            { href: "/profile", label: "My profile", icon: UserRound },
            { href: "/verify", label: "Verify", icon: ShieldCheck },
        ]
        : role === "STAFF"
            ? [
                { href: "/staff", label: "Dashboard", icon: LayoutDashboard },
                { href: "/staff/profile", label: "My profile", icon: UserRound },
                { href: "/verify", label: "Verify", icon: BadgeCheck },
            ]
            : [
                { href: "/admin", label: "Overview", icon: LayoutDashboard },
                { href: "/admin/residents", label: "Residents", icon: Users },
                { href: "/staff", label: "Requests", icon: Files },
                { href: "/admin/staff", label: "Staff", icon: Users },
                { href: "/admin/settings", label: "Setup", icon: Settings2 },
                { href: "/admin/activity", label: "Activity", icon: Activity },
                { href: "/verify", label: "Verify", icon: ShieldCheck },
            ];
    const pageTitle = pathname === "/" ? "Overview"
        : pathname === "/requests" ? "My requests"
            : pathname === "/profile" || pathname === "/staff/profile" || pathname === "/admin/profile" ? "My profile"
                : pathname === "/verify" ? "Document verification"
                    : pathname === "/admin/staff" ? "Staff accounts"
                        : pathname === "/admin/administrator-account" ? "Administrator account setup"
                            : pathname === "/admin/residents" ? "Resident profiles"
                                : pathname.startsWith("/admin/residents/") ? "Resident profile"
                                    : pathname === "/admin/settings" ? "Barangay setup"
                                        : pathname === "/admin/activity" ? "Activity log"
                                            : pathname === "/staff" ? "Request queue"
                                                : pathname === "/admin" ? "Administration"
                                                    : "Workspace";
    const section = role === "ADMIN" ? "System administration"
        : role === "STAFF" ? "Staff workspace"
            : "Resident portal";
    const initials = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    useEffect(() => {
        if (!mobileMenuOpen)
            return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        shellRef.current?.querySelector("#workspace-navigation a[href]")?.focus();
        function handleNavigationKeydown(event) {
            if (event.key === "Escape") {
                setMobileMenuOpen(false);
                mobileMenuButtonRef.current?.focus();
                return;
            }
            if (event.key !== "Tab")
                return;
            const sidebar = shellRef.current?.querySelector("#workspace-navigation");
            const focusable = sidebar?.querySelectorAll("a[href], button:not(:disabled)");
            if (!focusable?.length)
                return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
        window.addEventListener("keydown", handleNavigationKeydown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleNavigationKeydown);
        };
    }, [mobileMenuOpen]);
    function closeMobileMenu() {
        setMobileMenuOpen(false);
        mobileMenuButtonRef.current?.focus();
    }
    async function signOut() {
        if (signingOut)
            return;
        setSigningOut(true);
        setSignOutError("");
        try {
            const response = await fetch("/api/v1/auth/logout", { method: "POST" });
            if (!response.ok)
                throw new Error("Could not sign out. Please try again.");
            router.push("/login");
        }
        catch (error) {
            setSignOutError(error instanceof Error ? error.message : "Could not sign out. Please try again.");
        }
        finally {
            setSigningOut(false);
        }
    }
    return (<div className="app-shell" ref={shellRef}>
      {mobileMenuOpen && <button aria-label="Close navigation menu" className="mobile-nav-backdrop" onClick={closeMobileMenu} type="button"/>}
      <aside aria-label="Workspace navigation" className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`} id="workspace-navigation">
        <Link className="sidebar-brand mb-7 flex items-center gap-3 px-2" href="/">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#145b43] text-white">
            <span className="text-[19px] font-semibold">k.</span>
          </span>
          <span>
            <span className="block text-[15px] font-bold tracking-tight text-[#243a30]">konek<span className="font-normal">barangay</span></span>
            <span className="mt-0.5 block text-[10px] tracking-[.13em] text-[#88928c]">COMMUNITY SERVICES</span>
          </span>
        </Link>
        <button aria-label="Close navigation menu" className="button-icon mobile-sidebar-close" onClick={closeMobileMenu} type="button">
          <X size={18}/>
        </button>
        <p className="sidebar-label mb-2 px-3 text-[9px] font-bold tracking-[.12em] text-[#929d95]">WORKSPACE</p>
        <nav aria-label="Pages" className="flex flex-col gap-1">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === "/admin/residents" && pathname.startsWith(`${href}/`));
            return (<Link aria-current={active ? "page" : undefined} className={`nav-link ${active ? "active" : ""}`} href={href} key={href} onClick={() => setMobileMenuOpen(false)}>
                <Icon size={17} strokeWidth={1.8}/>
                <span>{label}</span>
              </Link>);
        })}
        </nav>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-heading min-w-0">
            <button aria-controls="workspace-navigation" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"} className="button-icon mobile-menu-toggle" onClick={() => setMobileMenuOpen((isOpen) => !isOpen)} ref={mobileMenuButtonRef} type="button">
              {mobileMenuOpen ? <X size={19}/> : <Menu size={19}/>}
            </button>
            <p className="hidden text-[10px] font-semibold uppercase tracking-[.13em] text-[#8b978f] sm:block">{section}</p>
            <p className="truncate text-[13px] font-semibold text-[#35473c]">{pageTitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-[11px] font-medium text-[#64756b] sm:flex"><span className="h-2 w-2 rounded-full bg-[#59a77a]"/> Secure services</span>
            <details className="group relative">
              <summary aria-label={`Account options for ${fullName}`} className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-[#e4eae3] bg-white py-1 pl-1.5 pr-2 text-left transition-colors hover:bg-[#f7faf6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5f9077] [&::-webkit-details-marker]:hidden">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#eff3ed] text-[10px] font-bold text-[#486658]">{initials}</span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block max-w-[140px] truncate text-[11px] font-semibold text-[#34443b]">{fullName}</span>
                  <span className="block max-w-[140px] truncate text-[10px] text-[#8a948e]">{email}</span>
                </span>
                <ChevronDown aria-hidden="true" className="text-[#748279] transition-transform group-open:rotate-180" size={14}/>
              </summary>
              <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-52 rounded-xl border border-[#e4eae3] bg-white p-2 shadow-lg">
                <Link className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-[12px] font-medium text-[#58675e] transition-colors hover:bg-[#f7faf6] hover:text-[#145b43]" href={role === "ADMIN" ? "/admin/profile" : role === "STAFF" ? "/staff/profile" : "/profile"}>
                  <UserRound size={15}/>
                  <span>Edit profile</span>
                </Link>
                <button aria-busy={signingOut} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-[12px] font-medium text-[#58675e] transition-colors hover:bg-[#f7faf6] hover:text-[#145b43] disabled:opacity-60" disabled={signingOut} onClick={signOut} type="button">
                  {signingOut ? <LoaderCircle className="animate-spin" size={15}/> : <LogOut size={15}/>}
                  <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                </button>
              </div>
            </details>
          </div>
        </header>
        {signOutError && <p aria-live="polite" className="mx-5 mt-3 rounded-md bg-[#fff5f2] px-3 py-2 text-[11px] text-[#a14d3d]">{signOutError}</p>}
        <main className="content-wrap">{children}</main>
      </div>
    </div>);
}
