import { ButtonLink } from "@/features/site/components/ui/button-link";
import { CONTAINER } from "@/features/site/components/ui/section";

export default function NotFound() {
  return (
    <section className="bg-canvas">
      <div className={`${CONTAINER} grid gap-10 py-28 lg:grid-cols-12 lg:py-40`}>
        <p className="site-label text-subtle lg:col-span-3">Error 404</p>
        <div className="lg:col-span-8">
          <h1 className="text-[2.6rem] leading-[1.05] sm:text-6xl">This page isn&apos;t here.</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">It may have moved, or the treatment may no longer be offered. Try our services directory or get in touch.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/services">Browse services</ButtonLink>
            <ButtonLink href="/contact" variant="outline">
              Contact us
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
