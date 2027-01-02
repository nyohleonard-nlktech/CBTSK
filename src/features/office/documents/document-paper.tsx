import type { ReactNode } from "react";
import { Crest } from "@/components/ui/crest";
import { seminary } from "@/content/site";
import type { CourseResult, IssuedDocumentRow, LetterContent, TranscriptContent } from "@/lib/data/types";
import { formatDate, formatTerm } from "@/lib/format";
import { siteUrl } from "@/lib/paths";
import { averagesOf, groupBySemester, oldestYearFirst } from "@/lib/results";

/** An admission letter or transcript exactly as it was issued, ready to print. */
export function DocumentPaper({ document }: { document: IssuedDocumentRow }) {
  return (
    <article className="card relative mx-auto max-w-[52rem] bg-white p-6 text-[1rem] leading-normal sm:p-12 print:max-w-none print:border-0 print:p-0">
      {document.revoked_at && <p role="alert" className="mb-6 border-4 border-danger p-3 text-center text-xl font-bold text-danger">CANCELLED on {formatDate(document.revoked_at)}. Not valid.</p>}
      <header className="flex items-center gap-5 border-b-2 border-crest pb-4">
        <Crest size={84} />
        <div>
          <p className="font-display text-2xl leading-tight">{seminary.name}</p>
          <p>{document.content.campus}</p>
          <p className="text-muted">{seminary.motto}</p>
        </div>
      </header>
      {document.kind === "admission_letter" ? <Letter document={document} content={document.content} /> : <Transcript document={document} content={document.content} />}
      <footer className="mt-10 border-t border-line pt-3 text-[0.9rem] text-muted">
        <p>Number {document.number}. Check that this document is real at {siteUrl}/verify with the code <strong className="whitespace-nowrap text-ink">{document.verify_code.replace(/(.{4})(?=.)/g, "$1 ")}</strong>.</p>
        <p>Valid only with a signature and the seminary’s stamp.</p>
      </footer>
    </article>
  );
}

function Signature({ name, title }: { name: string; title: string }) {
  return (
    <div className="mt-16 w-72 max-w-full break-inside-avoid border-t border-ink pt-2">
      <p className="font-semibold">{name}</p>
      <p>{title}</p>
    </div>
  );
}

function Letter({ document, content }: { document: IssuedDocumentRow; content: LetterContent }) {
  return (
    <>
      <div className="mt-8 flex flex-wrap justify-between gap-6">
        <div><p className="font-semibold">{content.name}</p>{content.address && <p className="max-w-xs">{content.address}</p>}</div>
        <div className="sm:text-right"><p>{formatDate(document.issued_at)}</p><p>Application {content.application_number}</p></div>
      </div>
      <h1 className="mt-10 text-2xl">Letter of admission</h1>
      <p className="mt-6">Dear {content.name},</p>
      <p className="mt-4 whitespace-pre-wrap">{content.body}</p>
      <p className="mt-6">Yours in Christ,</p>
      <Signature name={content.signatory_name} title={content.signatory_title} />
    </>
  );
}

const number = (value: number | null, digits = 2) => (value === null ? "" : String(Number(Number(value).toFixed(digits))));

function Transcript({ document, content }: { document: IssuedDocumentRow; content: TranscriptContent }) {
  const semesters = oldestYearFirst(groupBySemester(content.courses));
  const hasScale = content.courses.some((course) => course.letter !== null);
  const overall = averagesOf(content.courses);
  const facts = [
    ["Name", content.name], ["Matricule", content.matricule], ["Date of birth", formatDate(content.date_of_birth, "Not recorded")], ["Programme", content.programme],
    ["Study period", content.calendar ?? "Not recorded"], ["Enrolled on", formatDate(content.enrolled_on, "Not recorded")], ["Issued on", formatDate(document.issued_at)],
  ];
  return (
    <>
      <h1 className="mt-8 text-2xl">Official transcript</h1>
      <dl className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2 print:grid-cols-2">{facts.map(([label, value]) => <div key={label} className="flex gap-2"><dt className="shrink-0 text-muted">{label}:</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
      {semesters.map((semester) => (
        <section key={semester.key} className="mt-7 break-inside-avoid">
          <h2 className="text-lg">{semester.academicYear}, {formatTerm(semester.term)}</h2>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full border-collapse text-left">
              <thead><tr className="border-y border-ink"><Head>Code</Head><Head>Course</Head><Head end>Credits</Head><Head end>Mark</Head>{hasScale && <><Head end>Grade</Head><Head end>Points</Head></>}</tr></thead>
              <tbody>{semester.courses.map((course) => <CourseLine key={course.offering_id} course={course} hasScale={hasScale} />)}</tbody>
            </table>
          </div>
          <p className="mt-2 font-semibold">{describe(semester.averages)}</p>
        </section>
      ))}
      <p className="mt-7 border-y-2 border-crest py-3 text-lg font-bold">All semesters: {describe(overall)}</p>
      {content.scale.length > 0 && <p className="mt-4 text-[0.9rem]">Grading scale: {content.scale.map((band) => `${band.letter} from ${number(band.minimum)} (${number(band.points)} points${band.passed ? "" : ", not passed"})`).join("; ")}.</p>}
      <p className="mt-2 text-[0.9rem]">Marks are out of 100. Averages are weighted by credits.</p>
      {content.note && <p className="mt-2 whitespace-pre-wrap text-[0.9rem]">{content.note}</p>}
      <Signature name={content.signatory_name} title={content.signatory_title} />
    </>
  );
}

const describe = ({ mark, points, credits }: ReturnType<typeof averagesOf>) => `${number(credits)} credits, average ${number(mark)} out of 100${points === null ? "" : `, grade point average ${points.toFixed(2)}`}`;

function Head({ children, end }: { children: ReactNode; end?: boolean }) {
  return <th scope="col" className={`py-1.5 pr-3 font-semibold ${end ? "text-right" : ""}`}>{children}</th>;
}

function CourseLine({ course, hasScale }: { course: CourseResult; hasScale: boolean }) {
  const end = "py-1.5 pr-3 text-right tabular-nums";
  return (
    <tr className="border-b border-line">
      <td className="whitespace-nowrap py-1.5 pr-3">{course.course_code}</td><td className="py-1.5 pr-3">{course.course_title}</td>
      <td className={end}>{course.credits === null ? "–" : number(course.credits)}</td><td className={end}>{number(course.mark)}</td>
      {hasScale && <><td className={end}>{course.letter ?? "–"}</td><td className={end}>{course.points === null ? "–" : number(course.points)}</td></>}
    </tr>
  );
}
