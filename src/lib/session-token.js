import { SignJWT, jwtVerify } from "jose";
export const SESSION_COOKIE = "konekbrgy_session";
export const SESSION_TTL_SECONDS = 15 * 60;
export const APPLICATION_STATUS_COOKIE = "konekbrgy_application";
export const APPLICATION_STATUS_TTL_SECONDS = 30 * 24 * 60 * 60;
function signingKey() {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) {
        throw new Error("SESSION_SECRET must be configured with at least 32 characters");
    }
    return new TextEncoder().encode(secret);
}
export async function createSessionToken(session) {
    return new SignJWT({ email: session.email, role: session.role })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(session.userId)
        .setIssuedAt()
        .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
        .sign(signingKey());
}
export async function createApplicationStatusToken(session) {
    return new SignJWT({ email: session.email, role: "RESIDENT", purpose: "application-status" })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(session.userId)
        .setIssuedAt()
        .setExpirationTime(`${APPLICATION_STATUS_TTL_SECONDS}s`)
        .sign(signingKey());
}
export async function verifySessionToken(token) {
    try {
        const { payload } = await jwtVerify(token, signingKey(), { algorithms: ["HS256"] });
        if (typeof payload.sub !== "string" ||
            typeof payload.email !== "string" ||
            typeof payload.role !== "string" ||
            payload.purpose !== undefined ||
            !["RESIDENT", "STAFF", "ADMIN"].includes(payload.role)) {
            return null;
        }
        return { userId: payload.sub, email: payload.email, role: payload.role };
    }
    catch {
        return null;
    }
}
export async function verifyApplicationStatusToken(token) {
    try {
        const { payload } = await jwtVerify(token, signingKey(), { algorithms: ["HS256"] });
        if (typeof payload.sub !== "string" ||
            typeof payload.email !== "string" ||
            payload.role !== "RESIDENT" ||
            payload.purpose !== "application-status") {
            return null;
        }
        return { userId: payload.sub, email: payload.email, role: "RESIDENT" };
    }
    catch {
        return null;
    }
}
