import Image from "next/image";
import Link from "next/link";
import { clinicLogoLightSrc, clinicLogoSrc } from "@/components/shared/brand-logos";
import { cn } from "@/lib/utils";

// Intrinsic size of public/brand/ismile-logo.png, so the image reserves its space before it loads.
const LOGO_WIDTH = 216;
const LOGO_HEIGHT = 80;

/** The clinic's logo from public/brand/, in white on dark surfaces; the typographic wordmark stands in until a logo file exists. */
export function Logo({ name, tone = "dark", className }: { name: string; tone?: "dark" | "light"; className?: string }) {
  const lightSrc = tone === "light" ? clinicLogoLightSrc() : null;
  const src = lightSrc ?? clinicLogoSrc();
  if (src) {
    return (
      <Link href="/" aria-label={`${name}, home`} className={cn("block shrink-0", className)}>
        <Image src={src} alt="" width={LOGO_WIDTH} height={LOGO_HEIGHT} priority={tone === "dark"} unoptimized className={cn("h-full w-auto", tone === "light" && !lightSrc && "brightness-0 invert")} />
      </Link>
    );
  }
  return (
    <Link href="/" aria-label={`${name}, home`} className={cn("font-editorial text-[1.35rem] leading-none font-medium tracking-[-0.03em] whitespace-nowrap", tone === "dark" ? "text-ink" : "text-white", className)}>
      {name}
      <span className="text-clay" aria-hidden="true">
        .
      </span>
    </Link>
  );
}
