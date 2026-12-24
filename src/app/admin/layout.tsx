import { StaffShell } from "@/components/layouts/staff-shell";
import { requireAdmin } from "@/lib/auth/permissions";
import { api } from "@/trpc/server";

export default async function AdminLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await requireAdmin();
	const isCRO = session.user.role === "CRO";
	const openReports = isCRO
		? (await api.report.list({ status: "OPEN" })).openCount
		: 0;

	return (
		<StaffShell isCRO={isCRO} openReports={openReports}>
			{children}
		</StaffShell>
	);
}
