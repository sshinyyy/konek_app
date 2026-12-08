export function sessionMatchesActiveAccount(session, account) {
    return Boolean(account?.isActive && account.role === session.role);
}
export function roleCanAccessPath(role, pathname) {
    const staffPath = pathname === "/staff" ||
        /^\/api\/v1\/requests\/[^/]+\/decision\/?$/.test(pathname) ||
        /^\/api\/v1\/staff\/residents(?:\/|$)/.test(pathname);
    if (staffPath && role !== "STAFF" && role !== "ADMIN")
        return false;
    const adminPath = pathname === "/admin" || pathname.startsWith("/admin/");
    if (adminPath && role !== "ADMIN")
        return false;
    return true;
}
