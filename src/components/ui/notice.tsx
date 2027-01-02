import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";

const tones = {
  info: { style: "border-crest bg-crest-tint", Icon: Info, icon: "text-crest" },
  success: { style: "border-success bg-success-tint", Icon: CircleCheck, icon: "text-success" },
  warning: { style: "border-gold bg-gold-tint", Icon: CircleAlert, icon: "text-gold-ink" },
  error: { style: "border-danger bg-danger-tint", Icon: CircleAlert, icon: "text-danger" },
};

export type NoticeTone = keyof typeof tones;

/** An inline message. Errors interrupt a screen reader; everything else waits its turn. */
export function Notice({ tone = "info", title, children }: { tone?: NoticeTone; title?: string; children?: ReactNode }) {
  const { style, Icon, icon } = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 rounded-control border p-4 ${style}`}>
      <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${icon}`} />
      <div className="min-w-0 space-y-1 break-words">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
