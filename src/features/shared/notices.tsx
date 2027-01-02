"use client";

import { useCallback } from "react";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { formatDate } from "@/lib/format";
import { useQuery } from "@/lib/data/use-query";

/** Published notices for this person, newest first. The database picks the right audience. */
export function Notices({ limit = 50 }: { limit?: number }) {
  const { db } = useSession();
  const notices = useQuery(useCallback(
    () => db.from("announcements").select("id,title,body,published_at").eq("status", "published").order("published_at", { ascending: false }).limit(limit), [db, limit]));
  if (notices.loading) return <Loading />;
  if (!notices.data) return <Notice tone="error"><p>The notices could not be loaded. Reload the page to try again.</p></Notice>;
  if (notices.data.length === 0) return <p className="card p-8 text-center text-muted">No notices yet.</p>;
  return (
    <ul className="card divide-y divide-line">
      {notices.data.map((notice) => (
        <li key={notice.id} className="p-5">
          <h3 className="text-xl">{notice.title}</h3>
          <p className="text-muted">{formatDate(notice.published_at)}</p>
          <p className="mt-2 max-w-prose whitespace-pre-wrap">{notice.body}</p>
        </li>
      ))}
    </ul>
  );
}
