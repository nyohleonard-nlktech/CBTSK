import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { query, requireEditable } from "@/lib/server/database";
import { ApiError, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { deleteFile, temporaryLink } from "@/lib/server/storage";

type Context = { params: Promise<{ id: string }> };
type StoredDocument = { id: string; object_key: string; content_type: string; scan_status: string; status: string; is_owner: boolean; is_staff: boolean };

async function findDocument(id: string, userId: string): Promise<StoredDocument> {
  const [document] = await query<StoredDocument>(
    `select doc.id, doc.object_key, doc.content_type, doc.scan_status, app.status, app.applicant_user_id=$2 as is_owner,
       exists(select 1 from public.user_role_assignments where user_id=$2 and role_code in ('registrar','admin')) as is_staff
     from public.application_documents doc join public.applications app on app.id=doc.application_id where doc.id=$1`,
    [requireUuid(id), userId]);
  if (!document || !(document.is_owner || document.is_staff)) throw new ApiError(404, "Document not found.");
  return document;
}

/** Opens a document for its owner or for admissions staff. */
export async function GET(request: Request, { params }: Context) {
  return respond(async () => {
    const { userId } = await requireUser(request);
    const document = await findDocument((await params).id, userId);
    if (["infected", "rejected"].includes(document.scan_status)) throw new ApiError(409, "This file failed its security scan and cannot be opened.");
    if (!document.is_owner) {
      await query("insert into public.audit_events(actor_user_id,action,entity_type,entity_id) values($1,'document.open','application_document',$2)", [userId, document.id]);
    }
    return NextResponse.redirect(await temporaryLink(document.object_key, document.content_type), { status: 303, headers: { "Cache-Control": "no-store" } });
  });
}

/** Lets an applicant remove a document while the application is still open. */
export async function DELETE(request: Request, { params }: Context) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const document = await findDocument((await params).id, userId);
    if (!document.is_owner) throw new ApiError(403, "Only the applicant can delete this document.");
    requireEditable(document);
    // Checked again inside the deletion, in case the application was submitted a moment ago.
    const removed = await query(
      `delete from public.application_documents doc using
         (select id from public.applications where id=(select application_id from public.application_documents where id=$1)
          and status in ('draft','awaiting_information') for update) app
       where doc.id=$1 and doc.application_id=app.id returning doc.id`, [document.id]);
    if (removed.length === 0) throw new ApiError(409, "A submitted application is locked.");
    await deleteFile(document.object_key);
    return { deleted: true };
  });
}
