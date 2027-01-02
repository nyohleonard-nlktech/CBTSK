import { requireUser } from "@/lib/server/auth";
import { requireEditable, requireOwnApplication } from "@/lib/server/database";
import { readJson, requireSameOrigin, requireUuid, respond } from "@/lib/server/http";
import { startPayment } from "@/lib/server/payments";

/** Starts or continues the application fee checkout. The amount comes from the database, never from the browser. */
export async function POST(request: Request) {
  return respond(async () => {
    requireSameOrigin(request);
    const { userId } = await requireUser(request);
    const application = await requireOwnApplication(requireUuid((await readJson(request)).applicationId), userId);
    requireEditable(application);
    // Return to the address the applicant is using now, where they are signed in.
    const returnUrl = `${request.headers.get("origin")}/apply/step/payment`;
    return { checkoutUrl: await startPayment(application.id, application.email, returnUrl) };
  });
}
