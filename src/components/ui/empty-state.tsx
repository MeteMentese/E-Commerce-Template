import type { ReactNode } from "react";

export function EmptyState(props: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-3 rounded-sm border border-dashed border-border p-8 sm:p-10">
      <h2 className="text-xl">{props.title}</h2>
      {props.body && <p className="max-w-prose text-muted-foreground">{props.body}</p>}
      {props.children && <div className="mt-2 flex flex-wrap gap-3">{props.children}</div>}
    </div>
  );
}
