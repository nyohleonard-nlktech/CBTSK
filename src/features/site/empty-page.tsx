import { Notice } from "@/components/ui/notice";
import { seminary } from "@/content/site";

/** Shown on a page that staff have not filled in yet, or that could not be read. */
export function NothingYet({ failed, text }: { failed: boolean; text: string }) {
  if (failed) return <Notice tone="error"><p>This page could not be loaded. Try again in a few minutes.</p></Notice>;
  return <Notice><p>{text} For questions, write to <a className="text-link" href={`mailto:${seminary.generalEmail}`}>{seminary.generalEmail}</a>.</p></Notice>;
}
