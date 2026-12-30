import type { ReactNode } from "react";

export function AuthPanel(props: { title: string; body?: string; children: ReactNode }) {
  return (
    <div className="container-page py-14">
      <div className="mx-auto grid max-w-md gap-7">
        <div className="grid gap-2">
          <h1 className="text-3xl">{props.title}</h1>
          {props.body && <p className="text-muted-foreground">{props.body}</p>}
        </div>
        {props.children}
      </div>
    </div>
  );
}
