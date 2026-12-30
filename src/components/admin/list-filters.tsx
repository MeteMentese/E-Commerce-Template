import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { getAdminMessages, getMessages } from "@/i18n/server";

/** A GET form above admin lists, so a filtered view can be bookmarked. */
export async function ListFilters(props: {
  searchLabel?: string;
  q: string;
  selects?: {
    name: string;
    label: string;
    value: string;
    options: { value: string; label: string }[];
  }[];
}) {
  const [m, common] = await Promise.all([getAdminMessages(), getMessages()]);
  return (
    <form className="mb-6 flex flex-wrap items-end gap-3">
      {props.searchLabel && (
        <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium">
          {props.searchLabel}
          <Input type="search" name="q" defaultValue={props.q} maxLength={100} />
        </label>
      )}
      {props.selects?.map((select) => (
        <label key={select.name} className="grid gap-1.5 text-sm font-medium">
          {select.label}
          <Select name={select.name} defaultValue={select.value}>
            <option value="">{common.common.all}</option>
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      ))}
      <Button type="submit" variant="outline">
        {props.selects ? m.filter : m.search}
      </Button>
    </form>
  );
}
