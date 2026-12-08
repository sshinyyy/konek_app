import { prisma } from "@/lib/prisma";
const RLS_TRANSACTION_OPTIONS = {
    maxWait: 5_000,
    timeout: 15_000,
};
export async function withRlsContext(session, operation) {
    return prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw `
      SELECT
        set_config('app.current_user_id', ${session.userId}, true),
        set_config('app.current_user_role', ${session.role}, true)
    `;
        return operation(transaction);
    }, RLS_TRANSACTION_OPTIONS);
}
