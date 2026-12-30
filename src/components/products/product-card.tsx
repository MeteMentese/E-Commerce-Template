import Link from "next/link";
import type { ProductCardData } from "@/features/products/queries";
import { Availability } from "./availability";
import { Price } from "./price";
import { ProductImage } from "./product-image";

/** A product on the shelf with its price ticket on the shelf edge below it. */
export function ProductCard(props: {
  product: ProductCardData;
  headingLevel?: "h2" | "h3";
  priority?: boolean;
}) {
  const { product } = props;
  const Heading = props.headingLevel ?? "h3";
  const image = product.images[0];
  return (
    <article className="group relative" data-testid="product-card">
      <ProductImage
        src={image?.url}
        alt=""
        sizes="(min-width: 1024px) 25vw, 50vw"
        priority={props.priority ?? false}
      />
      <div className="border-t-3 border-shelf-edge pt-3">
        <Heading className="leading-snug font-medium tracking-normal">
          <Link
            href={`/products/${product.slug}`}
            className="group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0"
          >
            {product.name}
          </Link>
        </Heading>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
          <Price
            minor={product.priceMinor}
            compareAtMinor={product.compareAtMinor}
            currency={product.currency}
          />
          <Availability product={product} compact />
        </div>
      </div>
    </article>
  );
}

export function ProductGrid(props: {
  products: ProductCardData[];
  headingLevel?: "h2" | "h3";
  priorityCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
      {props.products.map((product, index) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            headingLevel={props.headingLevel ?? "h3"}
            priority={index < (props.priorityCount ?? 0)}
          />
        </li>
      ))}
    </ul>
  );
}
