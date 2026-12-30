import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/legal-page";
import { legalDocuments } from "@/config/legal";
import { getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalDocuments.refund.title[await getLocale()] };
}

export default function Page() {
  return <LegalPage documents={[{ key: "refund" }]} />;
}
