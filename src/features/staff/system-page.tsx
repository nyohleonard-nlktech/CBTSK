"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/status-badge";
import { Loading, useSession } from "@/features/session/session";
import { formatDateTime, humanize } from "@/lib/format";
import { callApi } from "@/lib/data/client";
import { useQuery } from "@/lib/data/use-query";

type Services = { portal: boolean; documents: boolean; emails: boolean; dailyJob: boolean; onlinePayments: boolean };
const services: { key: keyof Services; name: string; whenOff: string }[] = [
  { key: "portal", name: "Accounts and applications", whenOff: "Nobody can sign in." },
  { key: "documents", name: "Document uploads", whenOff: "Applicants cannot upload, so nobody can submit." },
  { key: "emails", name: "Emails", whenOff: "Emails wait in the queue. Referees get no link, so nobody can submit." },
  { key: "dailyJob", name: "Daily check", whenOff: "Failed emails and missed payment messages are not tried again. Add CRON_SECRET." },
  { key: "onlinePayments", name: "Online payment", whenOff: "Applicants pay at the bursary, and staff record the receipt." },
];

/** Tells staff what is switched on and which emails did not arrive. */
export function SystemPage() {
  const { db } = useSession();
  const status = useQuery(useCallback(() => callApi<Services>("/api/status", { method: "GET" }), []));
  const emails = useQuery(useCallback(() => db.from("email_outbox").select("*").neq("status", "sent").order("created_at", { ascending: false }).limit(100), [db]));
  const [message, setMessage] = useState("");

  async function retry() {
    const { data: count, error } = await db.rpc("admin_retry_emails");
    setMessage(error ? "The emails could not be queued again." : `${count} ${count === 1 ? "email is" : "emails are"} being sent again.`);
    await emails.reload();
  }

  if (status.loading || emails.loading) return <Loading />;
  return (
    <div className="space-y-6">
      <div><h1 className="text-4xl">System</h1><p className="mt-2 text-lg text-muted">Which services are switched on, and emails that have not been delivered.</p></div>
      {!status.data ? <Notice tone="error"><p>The services could not be checked. Reload the page to try again.</p></Notice> : (
        <section aria-label="Services" className="card divide-y divide-line">
          {services.map(({ key, name, whenOff }) => (
            <div key={key} className="flex items-center justify-between gap-4 p-5">
              <div><h2 className="font-sans text-lg font-bold">{name}</h2>{!status.data?.[key] && <p className="text-muted">{whenOff}</p>}</div>
              <Badge tone={status.data?.[key] ? "good" : "attention"}>{status.data?.[key] ? "On" : "Not set up"}</Badge>
            </div>
          ))}
        </section>
      )}
      <section aria-labelledby="emails-title" className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="emails-title" className="text-2xl">Emails not delivered</h2>
          {emails.data?.some((email) => email.status === "failed") && <Button tone="secondary" onClick={() => void retry()}>Send failed emails again</Button>}
        </div>
        <p role="status">{message}</p>
        {emails.failed ? <Notice tone="error"><p>The emails could not be loaded.</p></Notice> : !emails.data?.length ? <p className="mt-3 text-muted">Every email has been sent.</p> : (
          <ul className="mt-3 divide-y divide-line">
            {emails.data.map((email) => (
              <li key={email.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0"><p className="break-words font-semibold">{email.recipient}</p><p className="text-muted">{humanize(email.template_key)}, {formatDateTime(email.created_at)}</p>{email.last_error && <p className="text-danger">{email.last_error}</p>}</div>
                <Badge tone={email.status === "failed" ? "bad" : "neutral"}>{email.status === "failed" ? "Failed" : "Waiting"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
