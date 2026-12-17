import { Panel, TextLink } from "@/features/dashboard/components/dashboard-widgets";
import type { ActivityPage } from "@backend/features/activity/activity.types";
import { ActivityTable } from "./activity-table";
import { RefreshButton } from "./refresh-button";

/** Dashboard card with the latest changes; `null` data means the feed could not be read. */
export function RecentActivityPanel({ data, canViewTeam }: { data: Pick<ActivityPage, "entries" | "people"> | null; canViewTeam: boolean }) {
  return (
    <Panel
      title="Recent User Activity"
      action={
        <span className="flex items-center gap-2">
          <RefreshButton label="Refresh recent activity" />
          <TextLink href="/dashboard/activity">View all activities</TextLink>
        </span>
      }
      className="gap-2"
    >
      <p className="-mt-2 text-[13px] text-[#5E6B7E]">Monitor the latest activities performed by your team across the CRM.</p>
      {data === null ? (
        <p role="alert" className="py-6 text-center text-sm text-[#5E6B7E]">
          Recent activity couldn&apos;t be loaded. Use the refresh button to try again.
        </p>
      ) : data.entries.length ? (
        <ActivityTable entries={data.entries} people={data.people} canViewTeam={canViewTeam} />
      ) : (
        <p className="py-6 text-center text-sm text-[#5E6B7E]">No recent activity yet.</p>
      )}
    </Panel>
  );
}
