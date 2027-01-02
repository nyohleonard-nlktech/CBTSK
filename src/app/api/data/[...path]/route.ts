import { after } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { deliverQueuedEmails } from "@/lib/server/emails";
import { env } from "@/lib/server/env";
import { ApiError, requireSameOrigin, respond } from "@/lib/server/http";

/**
 * Passes database queries from our pages to the Neon Data API with the signed-in person's own token.
 * This route decides nothing: the rules in database/migrations say which rows and actions are allowed.
 */
const requestHeaders = ["accept", "content-type", "prefer", "range", "range-unit"];
const responseHeaders = ["content-type", "content-range"];

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  return respond(async () => {
    const resource = (await params).path.join("/");
    if (!/^(rpc\/)?[a-z_]+$/.test(resource)) throw new ApiError(404, "Not found.");
    const isChange = !["GET", "HEAD"].includes(request.method);
    if (isChange) requireSameOrigin(request);
    const { token } = await requireUser(request);

    const headers = new Headers({ Authorization: `Bearer ${token}` });
    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const answer = await fetch(`${env.dataApiUrl()}/${resource}${new URL(request.url).search}`, {
      method: request.method, headers, body: isChange ? await request.text() : undefined, cache: "no-store",
    });

    // Actions queue their emails in the database. Send them once the visitor has their answer.
    if (answer.ok && resource.startsWith("rpc/") && isChange) after(deliverQueuedEmails);

    const reply = new Headers({ "Cache-Control": "no-store" });
    for (const name of responseHeaders) {
      const value = answer.headers.get(name);
      if (value) reply.set(name, value);
    }
    return new Response(answer.body, { status: answer.status, headers: reply });
  });
}

export { handle as GET, handle as HEAD, handle as POST, handle as PATCH, handle as DELETE };
