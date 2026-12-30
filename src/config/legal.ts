import type { Locale, LocalizedText } from "./site";

/**
 * PLACEHOLDERS, NOT LEGAL TEXT.
 *
 * Every document below is an outline that tells you what a lawyer needs to
 * write. None of it is legally compliant and none of it should be shown to
 * paying customers. When a document has been reviewed:
 *   1. replace its sections,
 *   2. set `isPlaceholder: false`,
 *   3. change `version` (acceptance records store the version and a hash of the
 *      exact text the customer saw).
 */
export type LegalDocument = {
  version: string;
  isPlaceholder: boolean;
  title: LocalizedText;
  intro: LocalizedText;
  sections: { heading: LocalizedText; body: LocalizedText }[];
};

const outline = (tr: string, en: string, bodyTr: string, bodyEn: string) => ({
  heading: { tr, en },
  body: { tr: `[${bodyTr}]`, en: `[${bodyEn}]` },
});

export const legalDocuments = {
  privacy: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "Gizlilik politikası", en: "Privacy policy" },
    intro: {
      tr: "Hangi kişisel verilerin neden işlendiğini açıklayan metin buraya gelecek.",
      en: "The text explaining which personal data is processed, and why, goes here.",
    },
    sections: [
      outline(
        "Toplanan veriler",
        "Data collected",
        "Hesap, sipariş, teslimat ve teknik kayıt verilerini listeleyin",
        "List account, order, delivery and technical log data",
      ),
      outline(
        "Aktarımlar",
        "Transfers",
        "Ödeme, barındırma, e-posta ve kargo hizmet sağlayıcılarını belirtin",
        "Name the payment, hosting, email and delivery providers",
      ),
      outline(
        "Çerezler",
        "Cookies",
        "Oturum ve dil çerezleri ile varsa analiz araçlarını açıklayın",
        "Describe session and language cookies, and any analytics tools",
      ),
      outline(
        "Saklama süreleri",
        "Retention",
        "Her veri türü için süreyi ve dayanağını yazın",
        "State the period and legal basis for each type of data",
      ),
    ],
  },
  terms: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "Kullanım koşulları", en: "Terms of use" },
    intro: {
      tr: "Sitenin ve hesapların kullanım kuralları buraya gelecek.",
      en: "The rules for using the site and accounts go here.",
    },
    sections: [
      outline(
        "Taraflar",
        "Parties",
        "Şirket unvanı, adres, MERSİS ve iletişim bilgileri",
        "Company name, address, registry number and contact details",
      ),
      outline(
        "Hesap kullanımı",
        "Account use",
        "Hesap güvenliği ve yasaklı kullanımlar",
        "Account security and prohibited use",
      ),
      outline(
        "Fikri mülkiyet",
        "Intellectual property",
        "Marka, içerik ve dijital ürün lisans koşulları",
        "Brand, content and digital product licence terms",
      ),
    ],
  },
  refund: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "İade koşulları", en: "Refund policy" },
    intro: {
      tr: "Cayma hakkı, istisnalar ve iade adımları buraya gelecek.",
      en: "The right of withdrawal, its exceptions and the return steps go here.",
    },
    sections: [
      outline(
        "Cayma hakkı",
        "Right of withdrawal",
        "Süre, bildirim yöntemi ve istisnalar için hukuki görüş alın",
        "Get legal advice on the period, the notice method and exceptions",
      ),
      outline(
        "Dijital ürünler",
        "Digital products",
        "Anında ifa edilen dijital içerik için onay ve istisna koşulları",
        "Consent and exception terms for content delivered immediately",
      ),
      outline(
        "İade masrafları",
        "Return costs",
        "Kargo bedelini kimin karşıladığını yazın",
        "State who pays for return shipping",
      ),
    ],
  },
  distanceSales: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "Mesafeli satış sözleşmesi", en: "Distance sales agreement" },
    intro: {
      tr: "Avukatınızın hazırladığı sözleşme buraya gelecek. Sipariş bilgileri sözleşmeye eklenmelidir.",
      en: "The agreement prepared by your lawyer goes here. It must include the order details.",
    },
    sections: [
      outline(
        "Satıcı bilgileri",
        "Seller details",
        "Unvan, adres, telefon, e-posta, MERSİS",
        "Company name, address, phone, email, registry number",
      ),
      outline(
        "Sözleşme konusu ürün ve bedel",
        "Goods and price",
        "Ürün, vergiler dahil fiyat, teslimat ve ödeme bilgileri",
        "Goods, price including taxes, delivery and payment details",
      ),
      outline(
        "Teslimat",
        "Delivery",
        "Teslimat süresi, masrafı ve ifa imkânsızlığı",
        "Delivery period, cost and impossibility of performance",
      ),
      outline(
        "Uyuşmazlık",
        "Disputes",
        "Yetkili hakem heyeti ve mahkemeler",
        "Competent arbitration committees and courts",
      ),
    ],
  },
  preInformation: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "Ön bilgilendirme formu", en: "Preliminary information form" },
    intro: {
      tr: "Satın almadan önce gösterilmesi gereken bilgiler buraya gelecek.",
      en: "The information that must be shown before purchase goes here.",
    },
    sections: [
      outline(
        "Zorunlu bilgiler",
        "Required information",
        "Güncel mevzuata göre içeriği hukuk danışmanınız belirlemelidir",
        "Your legal adviser must define this under current legislation",
      ),
    ],
  },
  kvkk: {
    version: "placeholder-1",
    isPlaceholder: true,
    title: { tr: "KVKK aydınlatma metni", en: "KVKK data protection notice" },
    intro: {
      tr: "6698 sayılı Kanun kapsamındaki aydınlatma metni buraya gelecek.",
      en: "The notice required under Law No. 6698 goes here.",
    },
    sections: [
      outline(
        "Veri sorumlusu",
        "Data controller",
        "Şirketin kimliği ve varsa temsilcisi",
        "Identity of the company and its representative, if any",
      ),
      outline(
        "İşleme amaçları ve hukuki sebepler",
        "Purposes and legal grounds",
        "Her amaç için hukuki sebebi belirtin",
        "State the legal ground for each purpose",
      ),
      outline(
        "Yurt dışına aktarım",
        "Transfers abroad",
        "Supabase, Vercel ve e-posta sağlayıcısının veri bölgelerini değerlendirin",
        "Assess the data regions of Supabase, Vercel and the email provider",
      ),
      outline(
        "İlgili kişinin hakları",
        "Rights of the data subject",
        "Başvuru yöntemi ve süreleri",
        "How to apply and response times",
      ),
    ],
  },
} satisfies Record<string, LegalDocument>;

export type LegalDocumentKey = keyof typeof legalDocuments;

/** Documents the customer must accept before paying. */
export const CHECKOUT_AGREEMENTS = ["preInformation", "distanceSales"] as const;

/** The exact text shown to a customer, used for the acceptance hash. */
export function legalDocumentText(key: LegalDocumentKey, locale: Locale): string {
  const document: LegalDocument = legalDocuments[key];
  return [
    document.title[locale],
    document.intro[locale],
    ...document.sections.flatMap((s) => [s.heading[locale], s.body[locale]]),
  ].join("\n\n");
}
