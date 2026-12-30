import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export function Logo() {
  const { src, width, height } = siteConfig.logo;
  return (
    <Link href="/" className="shrink-0 text-xl font-bold tracking-tight">
      {src ? (
        <Image
          src={src}
          width={width}
          height={height}
          alt={siteConfig.name}
          unoptimized={src.endsWith(".svg")}
        />
      ) : (
        siteConfig.name
      )}
    </Link>
  );
}
