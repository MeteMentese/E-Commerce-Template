import { commerceConfig } from "@/config/commerce";
import { getMessages } from "@/i18n/server";
import { cn } from "@/lib/utils/cn";
import { fill } from "@/lib/utils/text";

export async function Availability(props: {
  product: { type: "PHYSICAL" | "DIGITAL"; trackInventory: boolean; stock: number };
  /** Cards stay quiet when everything is normal. */
  compact?: boolean;
}) {
  const { products: m } = await getMessages();
  const { type, trackInventory, stock } = props.product;
  const [text, tone] =
    trackInventory && stock === 0
      ? [m.outOfStock, "text-destructive"]
      : type === "DIGITAL"
        ? [m.digital, "text-muted-foreground"]
        : trackInventory && stock <= commerceConfig.catalog.lowStockThreshold
          ? [fill(m.lowStock, { count: stock }), "text-warning"]
          : [m.inStock, props.compact ? "text-muted-foreground" : "text-success"];
  return <span className={cn("text-sm", tone)}>{text}</span>;
}
