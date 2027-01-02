"use client";

import { Download, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Loading, useSession } from "@/features/session/session";
import { useAccess } from "@/features/staff/staff-shell";
import type { StudentStatus, StudentSummary } from "@/lib/data/types";
import { useQuery } from "@/lib/data/use-query";
import { AddStudent } from "./add-student";
import { MoveUp } from "./move-up";
import { DocumentView } from "@/features/office/documents/document-panels";
import { StackedTable } from "./stacked-table";
import { StudentDetails } from "./student-details";
import { describeBalance, statusOptions, StudentStatusBadge, studentStatuses } from "./student-status";
import { downloadStudents } from "./students-csv";

const pageSize = 25;

type ProgrammeName = { id: string; name: string };
type Filters = { search: string; programme: string; status: string; owing: boolean };
/** The same filters, as admin_list_students() takes them. */
export type StudentQuery = { p_search: string; p_programme_id?: string; p_status?: StudentStatus; p_owing?: boolean };

/** Filters are part of the address, so the back button and shared links work. */
function listPath({ search, programme, status, owing }: Filters, page = 0): string {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (programme) query.set("programme", programme);
  if (status) query.set("status", status);
  if (owing) query.set("owing", "yes");
  if (page) query.set("page", String(page));
  return `/admin/students${query.size ? `?${query}` : ""}`;
}

export function StudentsPage() {
  const params = useSearchParams();
  const openId = params.get("student");
  const documentId = params.get("document");
  if (documentId) return <DocumentView documentId={documentId} back={{ href: "/admin/students", label: "All students" }} />;
  if (openId) return <StudentDetails key={openId} studentId={openId} />;

  const status = params.get("status") ?? "";
  const filters: Filters = {
    search: params.get("search") ?? "",
    programme: params.get("programme") ?? "",
    status: status in studentStatuses ? status : "",
    owing: params.get("owing") === "yes",
  };
  return <StudentList filters={filters} page={Math.max(0, Math.floor(Number(params.get("page")) || 0))} />;
}

function StudentList({ filters, page }: { filters: Filters; page: number }) {
  const { db } = useSession();
  const { admissions } = useAccess();
  const [open, setOpen] = useState<"add" | "move" | null>(null);
  const [message, setMessage] = useState("");
  const { search, programme, status, owing } = filters;
  const list = useQuery(useCallback(
    () => db.rpc("admin_list_students", { ...toQuery({ search, programme, status, owing }), p_limit: pageSize, p_offset: page * pageSize }, { get: true }),
    [db, search, programme, status, owing, page]));
  const programmes = useQuery(useCallback(() => db.from("programmes").select("id,name").order("name"), [db]));
  const matches = Number(list.data?.[0]?.total ?? 0);
  const filtered = Boolean(search || programme || status || owing);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Students</h1>
        {admissions && (
          <div className="flex flex-wrap gap-3">
            <Button tone="secondary" onClick={() => setOpen("move")}>Move a year group up</Button>
            <Button tone="secondary" onClick={() => setOpen("add")}>Add an existing student</Button>
          </div>
        )}
      </div>
      {message && <Notice tone="success"><p>{message}</p></Notice>}
      {open === "add" && <AddStudent onClose={() => setOpen(null)} />}
      {open === "move" && <MoveUp onClose={() => setOpen(null)} onMoved={async (text) => { setOpen(null); setMessage(text); await list.reload(); }} />}
      {programmes.loading ? <Loading /> : <FilterForm key={listPath(filters)} filters={filters} programmes={programmes.data} />}

      {list.loading ? <Loading /> : !list.data ? (
        <Notice tone="error"><p>The students could not be loaded. Reload the page to try again.</p></Notice>
      ) : list.data.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="font-display text-2xl">Nobody here</p>
          <p className="mt-2 text-muted">{filtered || page > 0 ? "No student matches what you chose." : "An admitted applicant becomes a student when you enrol them on their application page."}</p>
          {(filtered || page > 0) && <Link href="/admin/students" className="text-link mt-2 inline-flex min-h-11 items-center">Show all students</Link>}
        </div>
      ) : (
        <>
          <DownloadButton key={listPath(filters)} filters={filters} />
          <StudentTable rows={list.data} />
        </>
      )}

      {matches > pageSize && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-4">
          {page > 0 && <Link className="text-link inline-flex min-h-11 items-center" href={listPath(filters, page - 1)}>Previous</Link>}
          <span>{page * pageSize + 1} to {Math.min(matches, (page + 1) * pageSize)} of {matches}</span>
          {(page + 1) * pageSize < matches && <Link className="text-link inline-flex min-h-11 items-center" href={listPath(filters, page + 1)}>Next</Link>}
        </nav>
      )}
    </div>
  );
}

/** Empty filters are left out, because the database reads a missing value as "all". */
function toQuery({ search, programme, status, owing }: Filters): StudentQuery {
  return { p_search: search, p_programme_id: programme || undefined, p_status: (status || undefined) as StudentStatus | undefined, p_owing: owing || undefined };
}

function FilterForm({ filters, programmes }: { filters: Filters; programmes: ProgrammeName[] | null }) {
  const router = useRouter();

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    router.push(listPath({
      search: String(form.get("search")).trim(), programme: String(form.get("programme")), status: String(form.get("status")), owing: form.has("owing"),
    }));
  }

  return (
    <form role="search" onSubmit={onSearch} className="card grid items-end gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_1fr_auto_auto]">
      <TextField label="Name, email or matricule" name="search" type="search" defaultValue={filters.search} />
      <SelectField
        label="Programme" name="programme" defaultValue={filters.programme} placeholder="All programmes"
        error={programmes === null ? "The programmes could not be loaded." : undefined}
        options={programmes?.map(({ id, name }) => ({ value: id, label: name })) ?? []}
      />
      <SelectField label="Status" name="status" defaultValue={filters.status} placeholder="All" options={statusOptions} />
      <CheckboxField label="Owes money" name="owing" defaultChecked={filters.owing} />
      <Button type="submit"><Search aria-hidden="true" className="size-5" />Search</Button>
    </form>
  );
}

function DownloadButton({ filters }: { filters: Filters }) {
  const { db } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    setFailed(!await downloadStudents(db, toQuery(filters)));
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <Button tone="secondary" busyLabel={busy && "Preparing the list…"} onClick={() => void download()}><Download aria-hidden="true" className="size-5" />Download list (CSV)</Button>
      {failed && <Notice tone="error"><p>The list could not be downloaded. Check your connection and try again.</p></Notice>}
    </div>
  );
}

function StudentTable({ rows }: { rows: StudentSummary[] }) {
  return (
    <StackedTable
      label="Students" className="card" rows={rows} keyOf={(row) => row.id}
      columns={[
        {
          title: "Student",
          show: (row) => (
            <>
              {/* The link covers the whole row, so the row is one large target. */}
              <Link href={`/admin/students?student=${row.id}`} className="text-link after:absolute after:inset-0">{row.display_name}</Link>
              <span className="block text-muted">{row.matricule}</span>
            </>
          ),
        },
        { title: "Programme", show: (row) => `${row.programme}, year ${row.study_year}` },
        { title: "Campus", show: (row) => row.campus },
        { title: "Status", show: (row) => <StudentStatusBadge status={row.status} /> },
        { title: "Balance", show: (row) => describeBalance(Number(row.balance)) },
      ]}
    />
  );
}
