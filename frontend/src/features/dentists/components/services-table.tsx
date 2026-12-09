"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { focusRing } from "./dentists-ui";

const ALL = "";
const fieldClass = cn("h-11 rounded-xl border border-[#D5DEEA] bg-white px-3.5 text-sm text-[#17334E]", focusRing);

/** Assigned services with a name search and a treatment-area filter. */
export function ServicesTable({ services }: { services: { name: string; category: string }[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of services) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
    return [...counts];
  }, [services]);

  const needle = query.trim().toLowerCase();
  const shown = services.filter((s) => (category === ALL || s.category === category) && s.name.toLowerCase().includes(needle));

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap gap-3 border-b border-[#E1E7EF] px-6 py-4">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search services</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#64748B]" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search services" className={cn(fieldClass, "w-full pl-10")} />
        </label>
        <label className="flex min-w-[220px] flex-col sm:w-auto">
          <span className="sr-only">Treatment area</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={fieldClass}>
            <option value={ALL}>All treatment areas ({services.length})</option>
            {categories.map(([name, count]) => (
              <option key={name} value={name}>
                {name} ({count})
              </option>
            ))}
          </select>
        </label>
      </div>

      {shown.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E1E7EF] text-[13px] text-[#64748B]">
                <th scope="col" className="px-6 py-3 font-medium">
                  Dental service
                </th>
                <th scope="col" className="px-6 py-3 font-medium">
                  Treatment area
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E7EF]">
              {shown.map((s) => (
                <tr key={s.name}>
                  <td className="px-6 py-4 text-[15px]">{s.name}</td>
                  <td className="px-6 py-4 text-sm text-[#64748B]">{s.category}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 py-10 text-center text-sm text-[#64748B]">No services match your search.</p>
      )}
    </div>
  );
}
