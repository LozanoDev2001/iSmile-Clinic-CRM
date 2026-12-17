"use client";

import { useEffect } from "react";
import Link from "next/link";
import { buttonClasses } from "@/features/site/components/ui/button-link";
import { CONTAINER } from "@/features/site/components/ui/section";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="bg-canvas">
      <div className={`${CONTAINER} grid gap-10 py-28 lg:grid-cols-12 lg:py-40`}>
        <p className="site-label text-subtle lg:col-span-3">Error</p>
        <div className="lg:col-span-8">
          <h1 className="text-[2.6rem] leading-[1.05] sm:text-6xl">Something went wrong.</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">This page could not be loaded just now. Please try again, or call the clinic if you need help.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className={buttonClasses("primary")}>
              Try again
            </button>
            <Link href="/" className={buttonClasses("outline")}>
              Go home
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
