export function canAccessSupportingDocument(userId, ownerId, role) {
    return role === "STAFF" || role === "ADMIN" || userId === ownerId;
}
