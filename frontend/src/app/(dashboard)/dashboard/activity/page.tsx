import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/shared/access-denied";
import { ActivityTable } from "@/features/activity/components/activity-table";
import { RefreshButton } from "@/features/activity/components/refresh-button";
import { cn } from "@/lib/utils";
import { ROLES, ROLE_LABELS } from "@backend/config/permissions";
import { ACTIVITY_ACTIONS, ACTIVITY_MODULES, ACTIVITY_MODULE_KEYS, visibleActions } from "@backend/features/activity/activity-catalog";
import { ACTIVITY_PAGE_SIZES, activityQuerySchema } from "@backend/features/activity/activity.schema";
import { getActivityPage, getActivitySummary, getActivityUsers } from "@backend/features/activity/activity.service";
import { can, requirePageUser } from "@backend/lib/authorization";

export const metadata: Metadata = { title: "Activity history" };

type Params = Record<string, string | string[] | undefined>;

const field = "h-10 min-w-0 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";
const label = "flex min-w-0 flex-col gap-1 text-xs text-[#46566B]";
const pageLink = "grid h-9 place-items-center rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] hover:bg-[#F4F6F9]";

/** Full activity history: every filter, the search and the paging run in the database, with the state kept in the URL. */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requirePageUser();
  if (!can(user, "audit.read")) return <AccessDenied />;

  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const query = activityQuerySchema.parse(raw);
  const [page, summary, users] = await Promise.all([getActivityPage(user, query), getActivitySummary(user), getActivityUsers(user)]);
  const canRead = (p: Parameters<typeof can>[1]) => can(user, p);
  const modules = ACTIVITY_MODULE_KEYS.filter((m) => canRead(ACTIVITY_MODULES[m].permission));
  const actions = visibleActions(canRead, { module: query.module || undefined });
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const first = page.total ? (page.page - 1) * page.pageSize + 1 : 0;
  const last = Math.min(page.total, page.page * page.pageSize);
  const filtered = Boolean(query.q || query.user || query.role || query.module || query.action || query.status || query.from || query.to);

  const hrefFor = (pageNo: number) => {
    const params = new URLSearchParams(Object.entries(raw).filter((e): e is [string, string] => Boolean(e[1])));
    params.set("page", String(pageNo));
    return `/dashboard/activity?${params.toString()}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href="/dashboard" className="text-xs text-[#1D5296] hover:underline">
            ← Dashboard
          </Link>
          <h1 className="text-[28px] leading-tight font-normal max-[720px]:text-2xl">Activity history</h1>
          <p className="text-[13px] text-[#5E6B7E]">Everything your team did in the CRM, newest first. Records are written by the system and cannot be edited.</p>
        </div>
        <dl className="flex gap-3">
          {[
            ["Today", summary.today],
            ["Changes today", summary.changesToday],
            ["Failed sign-ins, 7 days", summary.failedSignInsThisWeek],
          ].map(([term, value]) => (
            <div key={term} className="glass-card flex flex-col rounded-[18px] px-4 py-2.5">
              <dt className="text-[11px] text-[#5E6B7E]">{term}</dt>
              <dd className="text-lg font-medium tabular-nums">{Number(value).toLocaleString("en-PH")}</dd>
            </div>
          ))}
        </dl>
      </div>

      <section aria-label="Activity history" className="glass-card flex min-w-0 flex-col gap-4 rounded-[22px] px-5 py-[18px] max-[720px]:p-4">
        <form method="get" action="/dashboard/activity" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className={cn(label, "col-span-2 sm:col-span-3 lg:col-span-2")}>
            Search
            <input type="search" name="q" defaultValue={query.q} placeholder="Name, activity, module or record" className={field} />
          </label>
          <label className={label}>
            User
            <select name="user" defaultValue={query.user ?? ""} className={field}>
              <option value="">Everyone</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Role at the time
            <select name="role" defaultValue={query.role ?? ""} className={field}>
              <option value="">Any role</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Module
            <select name="module" defaultValue={query.module ?? ""} className={field}>
              <option value="">All modules</option>
              {modules.map((m) => (
                <option key={m} value={m}>
                  {ACTIVITY_MODULES[m].label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Action
            <select name="action" defaultValue={query.action ?? ""} className={field}>
              <option value="">All actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {ACTIVITY_ACTIONS[a].label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Status
            <select name="status" defaultValue={query.status ?? ""} className={field}>
              <option value="">Any status</option>
              <option value="succeeded">Succeeded</option>
              <option value="failed">Failed</option>
            </select>
          </label>
          <label className={label}>
            From
            <input type="date" name="from" defaultValue={query.from} className={field} />
          </label>
          <label className={label}>
            To
            <input type="date" name="to" defaultValue={query.to} className={field} />
          </label>
          <label className={label}>
            Order
            <select name="sort" defaultValue={query.sort} className={field}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
          <label className={label}>
            Per page
            <select name="pageSize" defaultValue={String(query.pageSize)} className={field}>
              {ACTIVITY_PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
            <button type="submit" className="btn-navy h-10 rounded-full px-5 text-sm font-medium text-white">
              Apply
            </button>
            {filtered ? (
              <Link href="/dashboard/activity" className="grid h-10 place-items-center rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] hover:bg-[#F4F6F9]">
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        <div className="flex items-center justify-between gap-2 border-t border-[#EDF0F4] pt-3 text-xs text-[#5E6B7E]">
          <span role="status">{page.total ? `Showing ${first.toLocaleString("en-PH")}–${last.toLocaleString("en-PH")} of ${page.total.toLocaleString("en-PH")} activities` : ""}</span>
          <RefreshButton label="Refresh activity" />
        </div>

        {page.entries.length ? (
          <ActivityTable entries={page.entries} people={page.people} canViewTeam={can(user, "users.read")} />
        ) : (
          <p className="py-10 text-center text-sm text-[#5E6B7E]">{filtered ? "No activity matches these filters." : "No recent activity yet."}</p>
        )}

        {pages > 1 ? (
          <nav aria-label="Activity pages" className="flex items-center justify-center gap-2 text-sm">
            {page.page > 1 ? (
              <Link href={hrefFor(page.page - 1)} className={pageLink}>
                Previous
              </Link>
            ) : null}
            <span className="px-2 text-[#5E6B7E]">
              Page {page.page.toLocaleString("en-PH")} of {pages.toLocaleString("en-PH")}
            </span>
            {page.page < pages ? (
              <Link href={hrefFor(page.page + 1)} className={pageLink}>
                Next
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
