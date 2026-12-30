import { Alert } from "@/components/ui/alert";
import { legalDocuments, type LegalDocument, type LegalDocumentKey } from "@/config/legal";
import { getLocale, getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

/** Renders one or more documents from src/config/legal.ts. */
export async function LegalPage(props: { documents: { key: LegalDocumentKey; id?: string }[] }) {
  const [locale, m] = await Promise.all([getLocale(), getMessages()]);
  return (
    <div className="container-page grid gap-16 py-10">
      {props.documents.map(({ key, id }, index) => {
        const document: LegalDocument = legalDocuments[key];
        const Title = index === 0 ? "h1" : "h2";
        const Heading = index === 0 ? "h2" : "h3";
        return (
          <article key={key} id={id} className="grid prose-legal gap-6">
            <Title className="text-3xl sm:text-4xl">{document.title[locale]}</Title>
            {document.isPlaceholder && (
              <Alert tone="warning" title={m.legal.placeholderTitle}>
                {m.legal.placeholderBody}
              </Alert>
            )}
            <p>{document.intro[locale]}</p>
            {document.sections.map((section) => (
              <section key={section.heading.en} className="grid gap-2">
                <Heading className="text-xl">{section.heading[locale]}</Heading>
                <p className="whitespace-pre-line">{section.body[locale]}</p>
              </section>
            ))}
            <p className="text-sm text-muted-foreground">
              {fill(m.legal.version, { version: document.version })}
            </p>
          </article>
        );
      })}
    </div>
  );
}
