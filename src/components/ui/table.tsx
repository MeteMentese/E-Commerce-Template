import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    // Focusable, so keyboard users can scroll wide tables on small screens.
    <div
      className="relative w-full overflow-x-auto"
      tabIndex={0}
      role="group"
      aria-label={props["aria-label"]}
    >
      <table className={cn("w-full border-collapse text-left", className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b py-2.5 pr-4 text-sm font-medium whitespace-nowrap text-muted-foreground last:pr-0",
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b py-3 pr-4 align-middle last:pr-0", className)} {...props} />;
}
