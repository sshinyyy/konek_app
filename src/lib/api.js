import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
export class ApiError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
export function errorResponse(error) {
    if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientInitializationError) {
        console.error("Database connection failed", error);
        return NextResponse.json({ error: "This service is temporarily unavailable. Please try again later." }, { status: 503 });
    }
    console.error("Unhandled API error", error);
    return NextResponse.json({ error: "An unexpected server error occurred." }, { status: 500 });
}
export async function readJson(request) {
    try {
        return await request.json();
    }
    catch {
        throw new ApiError(400, "A valid JSON request body is required.");
    }
}
export function assertSameOrigin(request) {
    const origin = request.headers.get("origin");
    if (!origin)
        return;
    try {
        if (new URL(origin).origin === new URL(request.url).origin)
            return;
    }
    catch {
        throw new ApiError(403, "Cross-origin requests are not permitted.");
    }
    throw new ApiError(403, "Cross-origin requests are not permitted.");
}
