import { can, type AuthUser } from "@backend/lib/authorization";

/** Front desk staff without the owner view get their week and worklist beside the side menu. */
export const showsFrontDeskRail = (user: AuthUser) => can(user, "dashboards.frontdesk") && !can(user, "dashboards.owner");
