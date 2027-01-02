import Image from "next/image";

/** The seminary crest. Decorative, because the seminary's name always stands beside it. */
export function Crest({ size = 48, className = "" }: { size?: number; className?: string }) {
  return <Image src="/crest.webp" alt="" width={size} height={size} className={`shrink-0 ${className}`} />;
}
