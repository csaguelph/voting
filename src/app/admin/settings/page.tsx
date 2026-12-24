import { GlobalSettings } from "@/components/admin/global-settings";
import { Page } from "@/components/layouts/page";
import { requireAdmin } from "@/lib/auth/permissions";

export default async function SettingsPage() {
	await requireAdmin();

	return (
		<Page
			title="Quorum settings"
			description="The percentage of eligible students who must vote for each type of ballot to count. These apply to every election."
		>
			<GlobalSettings />
		</Page>
	);
}
