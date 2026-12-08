"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Activity, BadgeCheck, Bell, ChevronDown, ChevronLeft, ChevronRight, Files, LayoutDashboard, Landmark, LoaderCircle, LogOut, Menu, Search, Settings2, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./app-shell.module.css";
export function AppShell({ role, email, fullName, children }) {
    const pathname = usePathname();
    const router = useRouter();
    const [signOutError, setSignOutError] = useState("");
    const [signingOut, setSigningOut] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [searchValue, setSearchValue] = useState("");
    const [searchOpen, setSearchOpen] = useState(false);
    const shellRef = useRef(null);
    const mobileMenuButtonRef = useRef(null);
    const searchRef = useRef(null);
    const reduceMotion = useReducedMotion();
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
                        : pathname === "/admin/administrator-account" ? "Administrator accounts"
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
    const displayName = (fullName || email || "Account").trim();
    const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const searchResults = searchValue.trim()
        ? nav.filter((item) => item.label.toLowerCase().includes(searchValue.trim().toLowerCase()))
        : [];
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
    useEffect(() => {
        if (!searchOpen)
            return;
        function closeSearch(event) {
            if (!searchRef.current?.contains(event.target))
                setSearchOpen(false);
        }
        document.addEventListener("pointerdown", closeSearch);
        return () => document.removeEventListener("pointerdown", closeSearch);
    }, [searchOpen]);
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
    return (<div className={`${styles.shell} ${sidebarCollapsed ? styles.collapsed : ""}`} ref={shellRef}>
      <AnimatePresence initial={false}>
        {mobileMenuOpen && <motion.button aria-label="Close navigation menu" animate={{ opacity: 1 }} className={styles.backdropVisible} exit={reduceMotion ? undefined : { opacity: 0 }} initial={{ opacity: 0 }} onClick={closeMobileMenu} transition={{ duration: reduceMotion ? 0 : 0.18 }} type="button"/>}
      </AnimatePresence>
      <aside aria-label="Workspace navigation" className={`${styles.sidebar} ${mobileMenuOpen ? styles.sidebarOpen : ""}`} id="workspace-navigation">
        <Link aria-label="Konek Barangay home" className={styles.brand} href="/">
          <span aria-hidden="true" className={styles.brandMark}><Landmark size={20}/></span>
          <span className={styles.brandText}>
            <span className={styles.brandName}>konekbarangay</span>
            <span className={styles.brandCaption}>COMMUNITY SERVICES</span>
          </span>
        </Link>
        <button aria-label="Close navigation menu" className={styles.mobileClose} onClick={closeMobileMenu} type="button">
          <X size={18}/>
        </button>
        <p className={styles.navLabel}>Workspace</p>
        <nav aria-label="Pages" className={styles.nav}>
          {nav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href === "/admin/residents" && pathname.startsWith(`${href}/`));
            return (<Link aria-current={active ? "page" : undefined} className={`${styles.navLink} ${active ? styles.navLinkActive : ""}`} href={href} key={href} onClick={() => {
                    setMobileMenuOpen(false);
                    setSearchOpen(false);
                    setSearchValue("");
                }} title={sidebarCollapsed ? label : undefined}>
                <Icon aria-hidden="true" size={17} strokeWidth={1.9}/>
                <span className={styles.navText}>{label}</span>
              </Link>);
        })}
        </nav>
        <div className={styles.sidebarFooter}>
          <div className={styles.accountMini}>
            <span aria-hidden="true" className={styles.avatar}>{initials}</span>
            <span className={styles.accountText}>
              <span className={styles.accountName}>{displayName}</span>
              <span className={styles.accountEmail}>{email}</span>
            </span>
          </div>
          <button aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={sidebarCollapsed} className={styles.collapseButton} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} type="button">
            {sidebarCollapsed ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}
            <span className={styles.collapseText}>{sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
          </button>
        </div>
      </aside>
      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.topbarStart}>
            <button aria-controls="workspace-navigation" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"} className={styles.mobileMenu} onClick={() => setMobileMenuOpen((isOpen) => !isOpen)} ref={mobileMenuButtonRef} type="button">
              {mobileMenuOpen ? <X size={18}/> : <Menu size={18}/>}
            </button>
            <div aria-label={`${section}, ${pageTitle}`} className={styles.pageContext}>
              <span className={styles.sectionName}>{section}</span>
              <span className={styles.pageTitle}>{pageTitle}</span>
            </div>
          </div>
          <div className={styles.topbarActions}>
            <div className={styles.search} ref={searchRef}>
              <Search aria-hidden="true" className={styles.searchIcon} size={15}/>
              <label className={styles.srOnly} htmlFor="workspace-search">Search workspace pages</label>
              <input
                aria-label="Search workspace pages"
                autoComplete="off"
                id="workspace-search"
                onChange={(event) => {
                    setSearchValue(event.target.value);
                    setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(event) => {
                    if (event.key === "Escape") {
                        setSearchOpen(false);
                        setSearchValue("");
                    }
                    else if (event.key === "Enter" && searchResults[0]) {
                        event.preventDefault();
                        router.push(searchResults[0].href);
                        setSearchValue("");
                        setSearchOpen(false);
                    }
                }}
                placeholder="Search pages"
                value={searchValue}
              />
              {searchOpen && searchResults.length > 0 && <nav aria-label="Page search results" className={styles.searchResults}>
                {searchResults.map(({ href, label, icon: Icon }) => <Link className={styles.searchResult} href={href} key={href} onClick={() => {
                    setSearchOpen(false);
                    setSearchValue("");
                }}>
                  <Icon aria-hidden="true" size={14}/>{label}
                </Link>)}
              </nav>}
            </div>
            <details className="relative">
              <summary aria-label="Notifications" className={styles.iconButton}>
                <Bell aria-hidden="true" size={17}/>
              </summary>
              <div className={styles.notificationPopover}>
                <p className={styles.popoverTitle}>Notifications</p>
                <p className={styles.popoverDescription}>In-app alerts are not enabled yet. Check your workspace dashboard for current requests and account updates.</p>
                <Link className={styles.popoverLink} href={role === "ADMIN" ? "/admin/activity" : role === "STAFF" ? "/staff" : "/requests"} onClick={() => {
                    setSearchValue("");
                    setSearchOpen(false);
                }}>
                  <Activity aria-hidden="true" size={14}/>{role === "ADMIN" ? "Review activity" : role === "STAFF" ? "Open request queue" : "View my requests"}
                </Link>
              </div>
            </details>
            <details className={`relative ${styles.profileDetails}`}>
              <summary aria-label={`Account options for ${displayName}`} className={styles.profileSummary}>
                <span aria-hidden="true" className={styles.avatar}>{initials}</span>
                <span className={styles.accountText}>
                  <span className={styles.accountName}>{displayName}</span>
                  <span className={styles.accountEmail}>{email}</span>
                </span>
                <ChevronDown aria-hidden="true" className={styles.profileChevron} size={14}/>
              </summary>
              <div className={styles.profilePopover}>
                <p className={styles.popoverTitle}>{displayName}</p>
                <p className={styles.popoverDescription}>{email}</p>
                <Link className={styles.popoverLink} href={role === "ADMIN" ? "/admin/profile" : role === "STAFF" ? "/staff/profile" : "/profile"} onClick={() => {
                    setSearchValue("");
                    setSearchOpen(false);
                }}>
                  <UserRound aria-hidden="true" size={14}/><span>Edit profile</span>
                </Link>
                <button aria-busy={signingOut} className={styles.signOutButton} disabled={signingOut} onClick={signOut} type="button">
                  {signingOut ? <LoaderCircle className="animate-spin" size={14}/> : <LogOut size={14}/>}
                  <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                </button>
              </div>
            </details>
          </div>
        </header>
        {signOutError && <p aria-live="polite" className="mx-5 mt-3 rounded-md bg-[#fff5f2] px-3 py-2 text-[11px] text-[#a14d3d]">{signOutError}</p>}
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className={styles.content}
            exit={reduceMotion ? undefined : { opacity: 0, y: -3, scale: 0.998 }}
            initial={{ opacity: 0, y: 8, scale: 0.995 }}
            key={pathname}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>);
}
