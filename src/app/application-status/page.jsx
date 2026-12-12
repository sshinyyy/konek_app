import Link from "next/link";
import { redirect } from "next/navigation";
import { getResidentApplicationAccess, getResidentApplicationStatus } from "@/lib/resident-application";
import { ResidentApplicationStatus } from "@/components/resident-application-status";

export default async function ApplicationStatusPage() {
    const access = await getResidentApplicationAccess();
    if (!access) {
        redirect("/login");
    }
    return <ResidentApplicationStatus initialStatus={{
        status: getResidentApplicationStatus(access.account),
        reviewMessage: access.account.reviewMessage,
        createdAt: access.account.createdAt.toISOString(),
    }}/>;
}
