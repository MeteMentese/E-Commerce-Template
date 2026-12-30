import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

const styles = {
  info: { box: "border-border bg-muted", Icon: Info },
  warning: { box: "border-warning/40 bg-warning-surface text-warning", Icon: TriangleAlert },
  error: { box: "border-destructive/40 bg-destructive/8 text-destructive", Icon: CircleAlert },
};

export function Alert(props: {
  tone?: keyof typeof styles;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const tone = props.tone ?? "info";
  const { box, Icon } = styles[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-sm border p-4", box, props.className)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="grid min-w-0 gap-1">
        {props.title && <p className="font-semibold">{props.title}</p>}
        {props.children && <div className="grid gap-3">{props.children}</div>}
      </div>
    </div>
  );
}
