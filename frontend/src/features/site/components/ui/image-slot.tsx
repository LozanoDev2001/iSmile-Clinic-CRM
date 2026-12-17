import Image from "next/image";
import { cn } from "@/lib/utils";
import { PHOTO_QUALITY } from "@/features/site/content/photos";
import { reveal as revealProps, type RevealEffect } from "@/features/site/lib/reveal";

/**
 * A photo at a fixed aspect ratio, with an optional caption. Without `src` it shows a quiet
 * placeholder at exactly the same size, so real clinic photos drop in without layout shifts.
 */
export function ImageSlot({ src, alt, label, ratio = "aspect-[4/3]", className, frameClassName, priority, sizes = "(min-width: 1024px) 50vw, 100vw", caption, reveal }: {
  src?: string;
  alt: string;
  label: string;
  ratio?: string;
  className?: string;
  frameClassName?: string;
  priority?: boolean;
  sizes?: string;
  caption?: string;
  // Defaults to a fade-up on scroll; priority (above-the-fold) images never animate.
  reveal?: RevealEffect | false;
}) {
  const effect = reveal ?? (priority ? false : "up");
  return (
    <figure {...(effect ? revealProps(effect) : {})} className={className}>
      <div className={cn("relative overflow-hidden bg-sand", ratio, frameClassName)}>
        {src ? (
          <Image src={src} alt={alt} fill sizes={sizes} quality={PHOTO_QUALITY} priority={priority} className="object-cover" />
        ) : (
          <div role="img" aria-label={`Photo placeholder: ${alt}`} className="absolute inset-0 flex items-end border border-line p-4">
            <span className="site-label text-ink/50">Photo to come · {label}</span>
          </div>
        )}
      </div>
      {caption && <figcaption className="mt-3 text-sm text-subtle">{caption}</figcaption>}
    </figure>
  );
}
