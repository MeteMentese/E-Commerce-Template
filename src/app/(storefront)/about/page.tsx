import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: siteConfig.about.title[await getLocale()] };
}

/** Text lives in siteConfig.about. */
export default async function AboutPage() {
  const locale = await getLocale();
  const { about } = siteConfig;
  return (
    <div className="container-page py-10">
      <div className="grid max-w-prose gap-6 text-lg leading-relaxed">
        <h1 className="text-3xl leading-tight sm:text-4xl">{about.title[locale]}</h1>
        {about.paragraphs.map((paragraph) => (
          <p key={paragraph.en}>{paragraph[locale]}</p>
        ))}
      </div>
    </div>
  );
}
