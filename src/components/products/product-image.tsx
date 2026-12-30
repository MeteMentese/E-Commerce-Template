import Image from "next/image";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Every product stands on the same backdrop. Cut-out images with a transparent
 * background sit on the shelf line; photos with `cover` fill the frame.
 */
export function ProductImage(props: {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-shelf", props.className)}>
      {props.src ? (
        <Image
          src={props.src}
          alt={props.alt}
          fill
          sizes={props.sizes}
          preload={props.priority ?? false}
          // SVG needs no resizing and is never accepted from uploads.
          unoptimized={props.src.endsWith(".svg") || props.src.startsWith("/api/media/")}
          className={props.src.endsWith(".svg") ? "object-contain object-bottom" : "object-cover"}
        />
      ) : (
        <Package className="absolute inset-0 m-auto size-1/4 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}
