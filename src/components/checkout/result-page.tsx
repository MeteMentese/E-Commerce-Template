import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function ResultPage(props: {
  Icon: LucideIcon;
  tone: "success" | "error" | "neutral";
  title: string;
  body: string;
  children: ReactNode;
}) {
  const tone = {
    success: "text-success",
    error: "text-destructive",
    neutral: "text-muted-foreground",
  }[props.tone];
  return (
    <div className="container-page py-16">
      <div className="grid max-w-xl justify-items-start gap-5">
        <props.Icon className={`size-10 ${tone}`} aria-hidden />
        <h1 className="text-3xl sm:text-4xl">{props.title}</h1>
        <p className="text-lg">{props.body}</p>
        {props.children}
      </div>
    </div>
  );
}
