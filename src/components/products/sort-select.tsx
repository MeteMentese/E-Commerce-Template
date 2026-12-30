"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId } from "react";
import { Select } from "@/components/ui/input";
import { SORT_OPTIONS, type SortOption } from "@/features/products/filters";
import { useI18n } from "@/i18n/client";

export function SortSelect({ value }: { value: SortOption }) {
  const { m } = useI18n();
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="whitespace-nowrap">
        {m.products.sort}
      </label>
      <Select
        id={id}
        className="w-auto"
        defaultValue={value}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          next.set("sort", event.target.value);
          next.delete("page");
          router.push(`${pathname}?${next}`);
        }}
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {m.products.sortOptions[option]}
          </option>
        ))}
      </Select>
    </div>
  );
}
