import { prisma } from "@/lib/prisma";
export async function withRlsContext(session, operation) {
    return prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw `
      SELECT
        set_config('app.current_user_id', ${session.userId}, true),
        set_config('app.current_user_role', ${session.role}, true)
    `;
        return operation(transaction);
    });
}
