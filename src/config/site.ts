/**
 * Everything that makes this template "your" shop starts here.
 * Colours and typography live in src/app/globals.css as design tokens.
 * Prices, shipping and tax rules live in src/config/commerce.ts.
 */
export type Locale = "tr" | "en";
export type LocalizedText = Record<Locale, string>;

export type NavLink = { href: string; label: LocalizedText };

export const siteConfig = {
  name: "Commerce Starter",
  description: {
    tr: "Yeniden kullanılabilir e-ticaret başlangıç şablonu",
    en: "A reusable e-commerce starter template",
  } satisfies LocalizedText,

  /** `src: null` renders the site name as a wordmark. */
  logo: { src: null as string | null, width: 132, height: 28 },

  /** BCP 47 locale used for number, price and date formatting per language. */
  defaultLocale: "tr" as Locale,
  locales: { tr: "tr-TR", en: "en-GB" } satisfies Record<Locale, string>,
  currency: "TRY",
  country: "TR",
  timeZone: "Europe/Istanbul",

  features: {
    /** Sell products that are shipped. */
    physicalProducts: true,
    /** Sell downloadable files. */
    digitalProducts: true,
    /** When off, customers buy one product at a time with "Buy now". */
    shoppingCart: true,
    coupons: true,
    /** When off, no shipping address is requested and nothing is charged. */
    shipping: true,
    productSearch: true,
    /**
     * Not implemented. Every order belongs to a verified account. Setting this
     * to true stops the server at startup instead of silently doing nothing.
     */
    guestCheckout: false as boolean,
    /** Shows "Continue with Google". Needs the provider enabled in Supabase. */
    googleLogin: false as boolean,
  },

  navigation: {
    main: [
      { href: "/products", label: { tr: "Tüm ürünler", en: "All products" } },
      { href: "/about", label: { tr: "Hakkımızda", en: "About" } },
      { href: "/contact", label: { tr: "İletişim", en: "Contact" } },
    ] satisfies NavLink[],
    help: [
      { href: "/contact", label: { tr: "İletişim", en: "Contact" } },
      { href: "/refund-policy", label: { tr: "İade koşulları", en: "Refund policy" } },
      {
        href: "/distance-sales-agreement",
        label: { tr: "Mesafeli satış sözleşmesi", en: "Distance sales agreement" },
      },
    ] satisfies NavLink[],
    legal: [
      { href: "/privacy", label: { tr: "Gizlilik", en: "Privacy" } },
      { href: "/kvkk", label: { tr: "KVKK aydınlatma metni", en: "KVKK notice" } },
      { href: "/terms", label: { tr: "Kullanım koşulları", en: "Terms of use" } },
    ] satisfies NavLink[],
  },

  /** Placeholder business details. Replace all of them before going live. */
  contact: {
    legalName: "[Şirket unvanı]",
    email: "destek@example.com",
    phone: "+90 212 000 00 00",
    address: "[Açık adres, ilçe / il]",
    hours: { tr: "Hafta içi 09.00–18.00", en: "Weekdays 09:00–18:00" } satisfies LocalizedText,
    taxOffice: "[Vergi dairesi]",
    taxNumber: "[VKN]",
    mersis: "[MERSİS no]",
  },

  /** Copy and image of the first screen of the home page. */
  home: {
    heading: {
      tr: "Her gün elinizin altında olacak eşyalar",
      en: "Things you will reach for every day",
    } satisfies LocalizedText,
    body: {
      tr: "Ev ve masa için sade ürünler, işinizi kolaylaştıran dijital dosyalar.",
      en: "Plain, useful goods for home and desk, and digital files that save you time.",
    } satisfies LocalizedText,
    image: "/demo/hero.svg",
  },

  about: {
    title: { tr: "Hakkımızda", en: "About" } satisfies LocalizedText,
    paragraphs: [
      {
        tr: "Bu mağaza bir başlangıç şablonudur. Gördüğünüz ürünler, fiyatlar ve şirket bilgileri örnektir.",
        en: "This shop is a starter template. The products, prices and company details are examples.",
      },
      {
        tr: "Kendi hikâyenizi buraya yazın: ne satıyorsunuz, ürünler nereden geliyor, müşteri bir sorun yaşarsa ne yapıyorsunuz?",
        en: "Write your own story here: what you sell, where it comes from, and what you do when a customer has a problem.",
      },
    ] satisfies LocalizedText[],
  },

  /** Leave empty to hide the links. */
  social: [] as { label: string; href: string }[],
};

export type FeatureName = keyof typeof siteConfig.features;

export function isFeatureEnabled(feature: FeatureName): boolean {
  return siteConfig.features[feature];
}

/** Configuration mistakes that must stop the server rather than surprise you. */
export function siteConfigProblems(config: typeof siteConfig = siteConfig): string[] {
  const problems: string[] = [];
  if (config.features.guestCheckout) {
    problems.push("features.guestCheckout is not implemented. Set it to false.");
  }
  if (!config.features.physicalProducts && !config.features.digitalProducts) {
    problems.push("Enable physicalProducts, digitalProducts, or both.");
  }
  return problems;
}
