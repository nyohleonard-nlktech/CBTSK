"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { applicationStatuses, Badge, StatusBadge } from "@/components/ui/status-badge";
import { Loading, useSession } from "@/features/session/session";
import { formatDate } from "@/lib/format";
import type { ApplicationStatus, ApplicationSummary } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { DocumentView } from "@/features/office/documents/document-panels";
import { ApplicationReview } from "./application-review";

const pageSize = 25;
/** In the order that staff work through them. */
const statusOrder: ApplicationStatus[] = ["submitted", "under_review", "awaiting_information", "waitlisted", "admitted", "enrolled", "rejected", "draft"];

type Filters = { status?: ApplicationStatus; search?: string; page?: number };

/** Filters are part of the address, so the back button and shared links work. */
function listPath({ status, search, page }: Filters): string {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (search) query.set("search", search);
  if (page) query.set("page", String(page));
  return `/admin/applications${query.size ? `?${query}` : ""}`;
}

export function ApplicationsPage() {
  const params = useSearchParams();
  const openId = params.get("application");
  const documentId = params.get("document");
  if (documentId) return <DocumentView documentId={documentId} back={{ href: "/admin/applications", label: "All applications" }} />;
  if (openId) return <ApplicationReview key={openId} applicationId={openId} />;

  const status = statusOrder.find((item) => item === params.get("status"));
  return <ApplicationQueue status={status} search={params.get("search") ?? ""} page={Math.max(0, Number(params.get("page")) || 0)} />;
}

function ApplicationQueue({ status, search, page }: { status?: ApplicationStatus; search: string; page: number }) {
  const router = useRouter();
  const { db } = useSession();
  const counts = useQuery(useCallback(() => db.rpc("admin_application_counts", undefined, { get: true }), [db]));
  const list = useQuery(useCallback(() => db.rpc("admin_list_applications", {
    p_search: search, p_status: status, p_limit: pageSize, p_offset: page * pageSize,
  }, { get: true }), [db, search, status, page]));

  const totalOf = (item: ApplicationStatus) => counts.data?.find((count) => count.status === item)?.total ?? 0;
  const matches = list.data?.[0]?.total ?? 0;

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(listPath({ status, search: String(new FormData(event.currentTarget).get("search")).trim() }));
  }

  return (
    <div className="space-y-6">
      <h1 className="text-4xl">Applications</h1>
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {[undefined, ...statusOrder].map((item) => (
          <Link
            key={item ?? "all"}
            href={listPath({ status: item, search })}
            aria-current={item === status ? "true" : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-white px-3 font-semibold hover:border-crest aria-[current=true]:border-crest aria-[current=true]:bg-crest aria-[current=true]:text-white"
          >
            {item ? applicationStatuses[item].label : "All"}
            <span className="font-normal">{item ? totalOf(item) : statusOrder.reduce((sum, each) => sum + totalOf(each), 0)}</span>
          </Link>
        ))}
      </nav>
      <form role="search" onSubmit={onSearch} className="flex max-w-xl gap-2">
        <input key={search} name="search" type="search" defaultValue={search} aria-label="Search by name, email or number" placeholder="Name, email or number" className="control" />
        <Button type="submit"><Search aria-hidden="true" className="size-5" />Search</Button>
      </form>

      {list.loading ? <Loading /> : !list.data ? (
        <Notice tone="error"><p>The applications could not be loaded. Reload the page to try again.</p></Notice>
      ) : list.data.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="font-display text-2xl">Nothing here</p>
          <p className="mt-2 text-muted">{search ? `No application matches “${search}”.` : "No application has this status."}</p>
          {(search || status) && <Link href={listPath({})} className="text-link mt-4 inline-block">Show all applications</Link>}
        </div>
      ) : <ApplicationTable rows={list.data} />}

      {matches > pageSize && (
        <nav aria-label="Pages" className="flex items-center gap-4">
          {page > 0 && <Link className="text-link" href={listPath({ status, search, page: page - 1 })}>Previous</Link>}
          <span>{page * pageSize + 1} to {Math.min(matches, (page + 1) * pageSize)} of {matches}</span>
          {(page + 1) * pageSize < matches && <Link className="text-link" href={listPath({ status, search, page: page + 1 })}>Next</Link>}
        </nav>
      )}
    </div>
  );
}

/** A table on wide screens; on phones each row becomes a block with its labels. */
function ApplicationTable({ rows }: { rows: ApplicationSummary[] }) {
  const cell = "flex justify-between gap-4 py-1 before:text-muted before:content-[attr(data-label)] md:table-cell md:px-4 md:py-3 md:before:content-none";
  return (
    <table className="card block w-full text-left md:table">
      <thead className="hidden border-b border-line text-muted md:table-header-group">
        <tr>{["Applicant", "Programme", "Fee", "Submitted", "Status"].map((title) => <th key={title} scope="col" className="px-4 py-3 font-semibold">{title}</th>)}</tr>
      </thead>
      <tbody className="block divide-y divide-line md:table-row-group">
        {rows.map((row) => (
          <tr key={row.id} className="relative block p-4 hover:bg-crest-tint md:table-row md:p-0">
            <td className="block pb-1 md:table-cell md:px-4 md:py-3">
              {/* The link covers the whole row, so the row is one large target. */}
              <Link href={`/admin/applications?application=${row.id}`} className="text-link after:absolute after:inset-0">{row.applicant_name || "Name not given"}</Link>
              <span className="block text-muted">{row.application_number}, {row.cycle}</span>
            </td>
            <td data-label="Programme" className={cell}>{row.programme ?? "Not chosen"}</td>
            <td data-label="Fee" className={cell}><Badge tone={row.fee_paid ? "good" : "neutral"}>{row.fee_paid ? "Paid" : "Not paid"}</Badge></td>
            <td data-label="Submitted" className={cell}>{formatDate(row.submitted_at, "Not yet")}</td>
            <td data-label="Status" className={cell}><StatusBadge status={row.status} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
