import { query } from "@/lib/server/database";
import { hashToken } from "@/lib/server/emails";
import { ApiError, readJson, requireSameOrigin, respond } from "@/lib/server/http";
import type { RefereeInvitation } from "@/features/referee/invitation";

const linkUnavailable = "This link is wrong, has expired or was already used.";
const maximumLength = 5000;

/**
 * Serves the /referee page. The secret in the emailed link is the only key.
 *   { token }                  returns who the recommendation is for
 *   { token, recommendation }  stores it and closes the link
 */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { token, recommendation } = await readJson(request);
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new ApiError(404, linkUnavailable);

    if (recommendation === undefined) {
      const [invitation] = await query<RefereeInvitation>(
        `select referee_name as "refereeName", relationship, applicant_name as "applicantName", expires_at as "expiresAt"
         from app_private.view_referee_invite($1)`, [hashToken(token)]);
      if (!invitation) throw new ApiError(410, linkUnavailable);
      return invitation;
    }
    if (typeof recommendation !== "string" || !recommendation.trim() || recommendation.length > maximumLength) {
      throw new ApiError(400, `Write a recommendation of up to ${maximumLength} characters.`);
    }
    const [{ stored }] = await query<{ stored: boolean }>("select app_private.submit_recommendation($1,$2) as stored", [hashToken(token), recommendation]);
    if (!stored) throw new ApiError(410, linkUnavailable);
    return { received: true };
  });
}
