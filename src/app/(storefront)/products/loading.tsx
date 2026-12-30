import { ProductGridSkeleton } from "@/components/products/product-grid-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="container-page py-10">
      <Skeleton className="mb-12 h-11 w-64" />
      <div className="lg:pl-72">
        <ProductGridSkeleton />
      </div>
    </div>
  );
}
