import { query } from "@/lib/server/database";
import { ApiError, requireUuid, respond } from "@/lib/server/http";
import { readFile } from "@/lib/server/storage";

/** Shows a website photo to anyone. Applicants' documents are in another table and can never be opened here. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    const [photo] = await query<{ object_key: string; content_type: string }>("select object_key,content_type from public.site_photos where id=$1", [requireUuid((await params).id)]);
    if (!photo) throw new ApiError(404, "Photo not found.");
    const file = await readFile(photo.object_key);
    // A photo never changes: a new one gets a new address.
    return new Response(file.body, { headers: { "Content-Type": photo.content_type, "Cache-Control": "public, max-age=31536000, immutable" } });
  });
}
