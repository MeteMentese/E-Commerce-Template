import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { getLocale, getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).contact.title };
}

export default async function ContactPage() {
  const [locale, { contact: m }] = await Promise.all([getLocale(), getMessages()]);
  const { contact } = siteConfig;
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid gap-1 border-b py-4 sm:grid-cols-[12rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <div className="container-page grid gap-10 py-10">
      <div className="grid gap-3">
        <h1 className="text-3xl sm:text-4xl">{m.title}</h1>
        <p className="text-lg">{m.intro}</p>
      </div>
      <dl className="max-w-3xl border-t">
        {row(
          m.email,
          <a href={`mailto:${contact.email}`} className="underline underline-offset-4">
            {contact.email}
          </a>,
        )}
        {row(
          m.phone,
          <a
            href={`tel:${contact.phone.replaceAll(" ", "")}`}
            className="underline underline-offset-4"
          >
            {contact.phone}
          </a>,
        )}
        {row(m.hours, contact.hours[locale])}
        {row(m.address, contact.address)}
      </dl>
      <section className="max-w-3xl">
        <h2 className="mb-4 text-xl">{m.company}</h2>
        <dl className="border-t">
          {row(m.company, contact.legalName)}
          {row(m.taxOffice, contact.taxOffice)}
          {row(m.taxNumber, contact.taxNumber)}
          {row(m.mersis, contact.mersis)}
        </dl>
      </section>
    </div>
  );
}
