import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5">
      <Skeleton className="h-10 w-60" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  );
}
