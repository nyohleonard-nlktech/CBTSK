import { randomUUID } from "node:crypto";
import { maximumUploadBytes } from "@/lib/upload-limits";
import { requireUser } from "@/lib/server/auth";
import { query, requireEditable, requireOwnApplication } from "@/lib/server/database";
import { detectFileType } from "@/lib/server/file-type";
import { ApiError, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { deleteFile, storeFile } from "@/lib/server/storage";

const maximumFilesPerKind = 5;
const maximumFiles = 40;

/** Stores one document for an applicant. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const form = await request.formData().catch(() => { throw new ApiError(400, "Invalid upload."); });
    const applicationId = requireUuid(form.get("applicationId"));
    const kind = form.get("kind");
    const file = form.get("file");
    if (typeof kind !== "string" || !/^[a-z0-9_]{2,64}$/.test(kind) || !(file instanceof File)) throw new ApiError(400, "Invalid upload.");
    if (file.size === 0 || file.size > maximumUploadBytes) throw new ApiError(413, "Files can be up to 4 MB.");

    requireEditable(await requireOwnApplication(applicationId, userId));
    const [{ requested, ofKind, all }] = await query<{ requested: boolean; ofKind: number; all: number }>(
      `select $2='medical_form' or exists(select 1 from public.applications app join public.programme_requirements needed
           on needed.programme_id=app.programme_id and needed.cycle_id=app.cycle_id
           where app.id=$1 and needed.requirement_type='document' and needed.active and needed.code=$2) as requested,
         count(*) filter (where kind=$2) as "ofKind", count(*) as "all"
       from public.application_documents where application_id=$1`, [applicationId, kind]);
    if (!requested) throw new ApiError(400, "Your programme does not ask for this document.");
    if (all >= maximumFiles) throw new ApiError(409, "This application has too many files. Delete some that you do not need.");
    if (ofKind >= maximumFilesPerKind) throw new ApiError(409, "Delete an earlier file of this type before you add another.");

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectFileType(bytes);
    if (!type) throw new ApiError(415, "This file is not a real PDF, JPG or PNG.");

    const key = `${userId}/${applicationId}/${randomUUID()}.${type.extension}`;
    await storeFile(key, bytes, type.contentType);
    try {
      const [document] = await query<{ id: string }>(
        `insert into public.application_documents(application_id,kind,object_key,original_filename,content_type,size_bytes)
         select id,$2,$3,$4,$5,$6 from public.applications where id=$1 and status in ('draft','awaiting_information') for update
         returning id`, [applicationId, kind, key, file.name.slice(0, 200), type.contentType, bytes.length]);
      if (!document) throw new ApiError(409, "A submitted application is locked.");
      return document;
    } catch (error) {
      await deleteFile(key).catch(() => {}); // Without a record nobody could ever find this file again.
      throw error;
    }
  });
}
