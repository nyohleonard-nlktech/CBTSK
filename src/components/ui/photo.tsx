import Image from "next/image";
import type { Photo as PhotoContent } from "@/content/photos";

export function Photo({ photo, className, priority = false }: { photo: PhotoContent; className?: string; priority?: boolean }) {
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      priority={priority}
      className={className}
    />
  );
}
