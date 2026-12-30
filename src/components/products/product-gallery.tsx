"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { fill } from "@/lib/utils/text";
import { ProductImage } from "./product-image";

export function ProductGallery(props: { images: { url: string; alt: string }[]; name: string }) {
  const { m } = useI18n();
  const [selected, setSelected] = useState(0);
  const current = props.images[selected];
  return (
    <div className="grid gap-4">
      <div className="border-b-3 border-shelf-edge">
        <ProductImage
          src={current?.url}
          alt={current?.alt || props.name}
          sizes="(min-width: 1024px) 50vw, 100vw"
          priority
        />
      </div>
      {props.images.length > 1 && (
        <ul className="flex flex-wrap gap-3">
          {props.images.map((image, index) => (
            <li key={image.url}>
              <button
                type="button"
                aria-label={fill(m.products.image, { index: index + 1 })}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                className="block w-20 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-foreground"
              >
                <ProductImage src={image.url} alt="" sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
