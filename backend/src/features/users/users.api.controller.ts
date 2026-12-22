import "server-only";
import { withApiHandler } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { getMemberPhoto } from "./team.service";

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/;
// The URL carries the row's update time, so a cached copy is never stale.
const PHOTO_CACHE = "private, max-age=31536000, immutable";

/** GET /api/team/:id/photo — a teammate's profile photo as an image, so lists don't inline large data URLs. */
export const getMemberPhotoHandler = withApiHandler<{ id: string }>(async (_request, { params }) => {
  const user = await requireAuth();
  const photo = await getMemberPhoto(user, (await params).id);
  const match = photo ? DATA_URL.exec(photo) : null;
  if (!match) throw Errors.notFound("photo");
  return new Response(Buffer.from(match[2], "base64"), { headers: { "Content-Type": match[1], "Cache-Control": PHOTO_CACHE, "X-Content-Type-Options": "nosniff" } });
});
