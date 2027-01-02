import type { DataClient } from "@/lib/data/client";
import type { StudentSummary } from "@/lib/data/types";
import { cameroonDate } from "@/lib/week";
import { studentStatuses } from "./student-status";
import type { StudentQuery } from "./students-page";

/** The database gives at most this many students at a time. */
const batchSize = 100;

/** Saves every student that matches the filter as a file. Returns false when the list could not be loaded. */
export async function downloadStudents(db: DataClient, filter: StudentQuery): Promise<boolean> {
  const students: StudentSummary[] = [];
  let total = 0;
  do {
    const { data, error } = await db.rpc("admin_list_students", { ...filter, p_limit: batchSize, p_offset: students.length }, { get: true });
    if (error) return false;
    if (data.length === 0) break;
    students.push(...data);
    total = Number(data[0].total);
  } while (students.length < total);

  saveFile(`students-${cameroonDate(new Date())}.csv`, toCsv(students));
  return true;
}

function toCsv(students: StudentSummary[]): string {
  const rows = students.map((student) => {
    const balance = Number(student.balance);
    return [
      student.display_name, student.matricule, student.programme, student.study_year, student.campus, studentStatuses[student.status].label,
      Math.max(0, balance), Math.max(0, -balance),
    ];
  });
  return [["Name", "Matricule", "Programme", "Year of study", "Campus", "Status", "To pay (CFA)", "Credit (CFA)"], ...rows]
    .map((row) => row.map(safeCell).join(",")).join("\r\n");
}

/** Spreadsheets run a cell that starts with = + - or @ as a formula. An apostrophe in front makes it plain text. */
function safeCell(value: string | number): string {
  const text = String(value);
  const harmless = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${harmless.replaceAll('"', '""')}"`;
}

function saveFile(name: string, content: string) {
  // The invisible first character tells Excel that the file has accented letters.
  const address = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // Some phones start the download a moment later, so the address stays valid for a minute.
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
