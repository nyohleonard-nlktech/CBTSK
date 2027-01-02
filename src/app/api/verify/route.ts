import { query } from "@/lib/server/database";
import { ApiError, readJson, requireSameOrigin, respond } from "@/lib/server/http";

/** Answers whether the code on a printed letter or transcript is real. The code is long enough that nobody can guess one. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { code } = await readJson(request);
    if (typeof code !== "string" || code.replace(/[^a-z0-9]/gi, "").length !== 12 || code.length > 40) throw new ApiError(404, "No document has this code. Check each letter and number.");
    const [found] = await query("select kind,number,name,programme,issued_at,revoked from app_private.verify_document($1)", [code]);
    if (!found) throw new ApiError(404, "No document has this code. Check each letter and number.");
    return found;
  });
}
