"use client";

import { useSearchParams } from "next/navigation";
import { ClassDetail } from "./class-detail";
import { ClassList, type ClassFilters } from "./class-list";
import { resultsStates } from "./class-labels";
import type { ResultsStatus } from "@/lib/data/types";

/** Shows one class when the address names it, otherwise the list. */
export function ClassesPage() {
  const params = useSearchParams();
  const openId = params.get("class");
  if (openId) return <ClassDetail key={openId} classId={openId} tab={params.get("tab") ?? "setup"} />;

  const filters: ClassFilters = {
    year: params.get("year") ?? "",
    term: params.get("term") ?? "",
    programme: params.get("programme") ?? "",
    results: (Object.keys(resultsStates) as ResultsStatus[]).find((state) => state === params.get("results")),
  };
  return <ClassList filters={filters} />;
}
