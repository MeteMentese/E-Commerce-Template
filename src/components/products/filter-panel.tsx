"use client";

import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import type { ProductFilters } from "@/features/products/filters";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils/cn";
import { minorToDecimal } from "@/lib/utils/money";

const toInput = (minor: number | null) =>
  minor === null ? "" : minorToDecimal(minor).replace(".", ",").replace(",00", "");

/** A GET form: filters live in the URL, can be shared and work without JavaScript. */
export function FilterPanel(props: {
  action: string;
  filters: ProductFilters;
  categories: { slug: string; name: string }[];
  showCategories: boolean;
}) {
  const { m } = useI18n();
  const [open, setOpen] = useState(false);
  const { filters } = props;
  const active =
    (props.showCategories && filters.category !== "") ||
    filters.minMinor !== null ||
    filters.maxMinor !== null ||
    filters.inStock;
  return (
    <aside aria-label={m.products.filters}>
      <Button
        variant="outline"
        className="w-full lg:hidden"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal aria-hidden />
        {m.products.filters}
      </Button>
      <form
        action={props.action}
        className={cn("grid gap-5 max-lg:mt-5 lg:sticky lg:top-24", !open && "max-lg:hidden")}
      >
        {filters.q && <input type="hidden" name="q" value={filters.q} />}
        {filters.sort !== "featured" && <input type="hidden" name="sort" value={filters.sort} />}
        {props.showCategories && (
          <Field label={m.products.category}>
            {(control) => (
              <Select {...control} name="category" defaultValue={filters.category}>
                <option value="">{m.products.allCategories}</option>
                {props.categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <fieldset className="grid gap-3">
          <legend className="mb-3 font-medium">{m.products.price}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label={m.products.minPrice}>
              {(control) => (
                <Input
                  {...control}
                  name="min"
                  inputMode="decimal"
                  defaultValue={toInput(filters.minMinor)}
                />
              )}
            </Field>
            <Field label={m.products.maxPrice}>
              {(control) => (
                <Input
                  {...control}
                  name="max"
                  inputMode="decimal"
                  defaultValue={toInput(filters.maxMinor)}
                />
              )}
            </Field>
          </div>
        </fieldset>
        <CheckboxField label={m.products.inStockOnly}>
          {(control) => (
            <Checkbox {...control} name="stock" value="1" defaultChecked={filters.inStock} />
          )}
        </CheckboxField>
        <Button type="submit" variant="outline">
          {m.products.apply}
        </Button>
        {active && (
          <Button variant="link" size="inline" asChild>
            <Link href={props.action}>{m.products.clear}</Link>
          </Button>
        )}
      </form>
    </aside>
  );
}
