"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { Photo } from "@/components/ui/photo";
import type { Photo as PhotoContent } from "@/content/photos";

/** A row of photos that visitors swipe or step through. It never moves by itself. */
export function PhotoStrip({ photos, label }: { photos: PhotoContent[]; label: string }) {
  const strip = useRef<HTMLUListElement>(null);
  const step = (direction: 1 | -1) => {
    const width = strip.current?.firstElementChild?.clientWidth ?? 0;
    strip.current?.scrollBy({ left: direction * (width + 16) });
  };
  const buttonStyle = "grid size-12 place-items-center rounded-control border border-line-strong bg-white hover:border-crest hover:text-crest";

  return (
    <div role="group" aria-label={label}>
      <ul ref={strip} tabIndex={0} aria-label={label} className="flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto scroll-smooth px-5 pb-4 lg:scroll-px-[max(1.25rem,calc((100vw-76rem)/2))] lg:px-[max(1.25rem,calc((100vw-76rem)/2))]">
        {photos.map((photo) => (
          <li key={photo.src} className="shrink-0 snap-start">
            <figure>
              <Photo photo={photo} className="h-64 w-[80vw] rounded-control object-cover sm:h-96 sm:w-auto" />
              <figcaption className="mt-2 text-muted">{photo.caption}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
      <div className="page-width mt-2 flex gap-2">
        <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={buttonStyle}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" aria-label="Next photo" onClick={() => step(1)} className={buttonStyle}><ChevronRight aria-hidden="true" /></button>
      </div>
    </div>
  );
}
