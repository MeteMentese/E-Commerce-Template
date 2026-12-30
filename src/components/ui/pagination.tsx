import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

type Params = Record<string, string | string[] | undefined>;

export async function Pagination(props: {
  path: string;
  params: Params;
  page: number;
  pageCount: number;
}) {
  if (props.pageCount <= 1) return null;
  const m = await getMessages();
  const href = (page: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(props.params)) {
      const text = Array.isArray(value) ? value[0] : value;
      if (text && key !== "page") query.set(key, text);
    }
    if (page > 1) query.set("page", String(page));
    const search = query.toString();
    return search ? `${props.path}?${search}` : props.path;
  };
  const step = (page: number, label: string, rel: string) =>
    page < 1 || page > props.pageCount ? (
      <Button variant="outline" disabled>
        {label}
      </Button>
    ) : (
      <Button variant="outline" asChild>
        <Link href={href(page)} rel={rel}>
          {label}
        </Link>
      </Button>
    );
  return (
    <nav aria-label={m.common.pagination} className="mt-12 flex items-center justify-between gap-4">
      {step(props.page - 1, m.common.previousPage, "prev")}
      <p className="text-muted-foreground">
        {fill(m.common.pageOf, { page: props.page, total: props.pageCount })}
      </p>
      {step(props.page + 1, m.common.nextPage, "next")}
    </nav>
  );
}
