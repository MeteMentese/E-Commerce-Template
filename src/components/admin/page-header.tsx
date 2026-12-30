import type { ReactNode } from "react";

export function PageHeader(props: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl">{props.title}</h1>
      {props.children && <div className="flex flex-wrap items-center gap-3">{props.children}</div>}
    </div>
  );
}
