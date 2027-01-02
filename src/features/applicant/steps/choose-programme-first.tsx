import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { stepPath } from "../steps";

/** Shown in sections whose content depends on the programme. */
export function ChooseProgrammeFirst({ reason }: { reason: string }) {
  return <Notice tone="warning"><p>{reason} <Link href={stepPath("pick_course")} className="text-link">Choose your programme first</Link>.</p></Notice>;
}
