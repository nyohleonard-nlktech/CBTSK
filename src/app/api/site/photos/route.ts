import { randomUUID } from "node:crypto";
import { maximumUploadBytes } from "@/lib/upload-limits";
import { requireUser } from "@/lib/server/auth";
import { query } from "@/lib/server/database";
import { detectFileType } from "@/lib/server/file-type";
import { ApiError, requireSameOrigin, respond } from "@/lib/server/http";
import { deleteFile, storeFile } from "@/lib/server/storage";

/** Stores a photo for the public website. Everyone can see it, so only admissions staff may add one. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const [staff] = await query("select 1 from public.user_role_assignments where user_id=$1 and role_code in ('registrar','admin')", [userId]);
    if (!staff) throw new ApiError(403, "Staff access required.");
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ApiError(400, "Choose a photo.");
    if (file.size > maximumUploadBytes) throw new ApiError(413, "Photos can be up to 4 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectFileType(bytes);
    if (!type?.contentType.startsWith("image/")) throw new ApiError(415, "Choose a JPG or PNG photo.");

    const key = `website/${randomUUID()}.${type.extension}`;
    await storeFile(key, bytes, type.contentType);
    try {
      const [photo] = await query<{ id: string }>("insert into public.site_photos(object_key,content_type,uploaded_by) values($1,$2,$3) returning id", [key, type.contentType, userId]);
      return photo;
    } catch (error) {
      await deleteFile(key).catch(() => {});
      throw error;
    }
  });
}
