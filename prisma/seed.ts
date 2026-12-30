/**
 * Demonstration data: npm run db:seed
 *
 * Safe to run again: existing records are left alone. Demo accounts are created
 * only for mock login on a local database, and have no password anywhere.
 */
import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { MOCK_ACCOUNTS } from "../src/features/auth/constants";
import { mockAuthId } from "../src/features/auth/mock-id";
import { PrismaClient } from "../src/generated/prisma/client";
import { createPgAdapter } from "../src/lib/database/connection";
import { buildSearchText } from "../src/lib/utils/text";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(connectionString).hostname);
if (process.env.APP_MODE === "production") {
  throw new Error("Refusing to add demonstration data in production");
}
const prisma = new PrismaClient({ adapter: createPgAdapter(connectionString) });

const categories = [
  {
    slug: "mutfak",
    name: "Mutfak",
    description: "Sofrada ve tezgâhta her gün kullanılan parçalar.",
    imageUrl: "/demo/surahi.svg",
  },
  {
    slug: "yasam",
    name: "Yaşam alanı",
    description: "Oturma odası ve yatak odası için ışık, tekstil ve bitki.",
    imageUrl: "/demo/lamba.svg",
  },
  {
    slug: "calisma",
    name: "Çalışma",
    description: "Masa başında ve yolda işinize yarayan ürünler.",
    imageUrl: "/demo/defter.svg",
  },
  {
    slug: "dijital",
    name: "Dijital",
    description: "Ödemeden hemen sonra indirebileceğiniz şablon, simge ve görseller.",
    imageUrl: "/demo/simgeler.svg",
  },
];

type SeedProduct = {
  slug: string;
  sku: string;
  name: string;
  summary: string;
  description: string;
  category: string;
  priceMinor: number;
  compareAtMinor?: number;
  stock?: number;
  featured?: boolean;
  image: string;
  file?: { name: string; source: string };
};

const products: SeedProduct[] = [
  {
    slug: "seramik-kupa-lacivert",
    sku: "MUT-001",
    name: "Seramik kupa, mavi",
    summary: "350 ml, elde sırlanmış stoneware kupa.",
    description:
      "Alt kısmı sırsız bırakıldığı için elde kaymaz. Bulaşık makinesinde ve mikrodalgada kullanılabilir.\n\nHacim: 350 ml\nYükseklik: 9,5 cm\nMalzeme: stoneware seramik",
    category: "mutfak",
    priceMinor: 34_990,
    stock: 48,
    featured: true,
    image: "kupa",
  },
  {
    slug: "cam-surahi",
    sku: "MUT-002",
    name: "Cam sürahi, mantar kapaklı",
    summary: "1 litrelik, buzdolabı kapağına sığan sürahi.",
    description:
      "Isıya dayanıklı borosilikat cam. Geniş ağzı sayesinde fırçayla kolayca yıkanır.\n\nHacim: 1 litre\nYükseklik: 26 cm\nKapak: doğal mantar",
    category: "mutfak",
    priceMinor: 42_900,
    stock: 23,
    image: "surahi",
  },
  {
    slug: "ceviz-kesme-tahtasi",
    sku: "MUT-003",
    name: "Kesme tahtası",
    summary: "Tek parça masif ahşap, asma delikli.",
    description:
      "Gıdaya uygun yağla işlem görmüştür. Suda bekletmeyin, ayda bir yağlayın.\n\nÖlçü: 42 × 24 × 2 cm\nAğırlık: 1,3 kg",
    category: "mutfak",
    priceMinor: 64_900,
    stock: 4,
    image: "tahta",
  },
  {
    slug: "masa-lambasi-hardal",
    sku: "YAS-001",
    name: "Masa lambası, hardal",
    summary: "Kumaş başlıklı, kademeli ışık ayarlı.",
    description:
      "Kablodaki düğmeyle üç kademede ayarlanır. E14 duylu, ampul dahil değildir.\n\nYükseklik: 46 cm\nKablo: 1,8 m",
    category: "yasam",
    priceMinor: 129_000,
    compareAtMinor: 149_000,
    stock: 11,
    featured: true,
    image: "lamba",
  },
  {
    slug: "yun-battaniye",
    sku: "YAS-002",
    name: "Yün battaniye",
    summary: "%80 yün, iki kişilik koltuk örtüsü.",
    description:
      "Yumuşak dokulu, püsküllü kenarlı. 30 derecede yün programında yıkayın.\n\nÖlçü: 140 × 200 cm\nİçerik: %80 yün, %20 polyamid",
    category: "yasam",
    priceMinor: 189_000,
    stock: 9,
    image: "battaniye",
  },
  {
    slug: "saksi-ve-bitki",
    sku: "YAS-003",
    name: "Toprak saksı ve bitki",
    summary: "Az ışıkta büyüyen, haftada bir su isteyen bitkiyle.",
    description:
      "Altı delikli toprak saksı, tabağıyla birlikte gelir. Kargoda özel kutuyla korunur.\n\nSaksı çapı: 16 cm\nToplam boy: 35-45 cm",
    category: "yasam",
    priceMinor: 47_500,
    stock: 15,
    featured: true,
    image: "saksi",
  },
  {
    slug: "calar-saat",
    sku: "YAS-004",
    name: "Çalar saat",
    summary: "Sessiz çalışan mekanizma, okunaklı kadran.",
    description: "Tik tak sesi çıkarmaz. Bir adet AA pille çalışır, pil dahildir.\n\nÇap: 11 cm",
    category: "yasam",
    priceMinor: 58_000,
    stock: 0,
    image: "saat",
  },
  {
    slug: "noktali-defter",
    sku: "CAL-001",
    name: "Noktalı defter, A5",
    summary: "192 sayfa, mürekkebi arkaya geçirmeyen kâğıt.",
    description:
      "Dikişli cildi sayesinde masada düz açılır. Lastik bantlı ve ayraçlıdır.\n\nBoyut: A5\nKâğıt: 100 g/m²",
    category: "calisma",
    priceMinor: 24_900,
    stock: 120,
    featured: true,
    image: "defter",
  },
  {
    slug: "celik-termos",
    sku: "CAL-002",
    name: "Çelik termos",
    summary: "500 ml, sıcağı 12 saat koruyan çift cidarlı gövde.",
    description:
      "Kapağı bardak olarak kullanılır. Sızdırmaz, çantada yan yatabilir.\n\nHacim: 500 ml\nMalzeme: 18/8 paslanmaz çelik",
    category: "calisma",
    priceMinor: 74_900,
    stock: 31,
    image: "termos",
  },
  {
    slug: "bez-canta",
    sku: "CAL-003",
    name: "Kalın bez çanta",
    summary: "Dizüstü bilgisayar sığar, omuza takılır.",
    description:
      "340 g/m² pamuklu kumaş, içinde fermuarlı cep var.\n\nÖlçü: 38 × 42 × 10 cm\nTaşıma: 15 kg",
    category: "calisma",
    priceMinor: 32_900,
    stock: 64,
    image: "canta",
  },
  {
    slug: "haftalik-planlayici",
    sku: "DIJ-001",
    name: "Haftalık planlayıcı şablonu",
    summary: "Yazdırılabilir, tarihsiz haftalık plan sayfası.",
    description:
      "Tarayıcınızda açın ve istediğiniz kadar yazdırın. A4 yatay düzen.\n\nDosya: HTML\nKullanım: kişisel",
    category: "dijital",
    priceMinor: 9_900,
    image: "planlayici",
    file: { name: "haftalik-planlayici.html", source: "planner" },
  },
  {
    slug: "simge-seti",
    sku: "DIJ-002",
    name: "Simge seti",
    summary: "Uygulama ve sunumlar için dokuz renkli simge.",
    description: "Her boyutta net kalan vektör dosyası.\n\nDosya: SVG\nKullanım: ticari ve kişisel",
    category: "dijital",
    priceMinor: 14_900,
    image: "simgeler",
    file: { name: "simge-seti.svg", source: "simgeler.svg" },
  },
  {
    slug: "duvar-kagidi-paketi",
    sku: "DIJ-003",
    name: "Duvar kâğıdı paketi",
    summary: "Telefon ve tablet için iki manzara.",
    description: "Dağ ve deniz manzarası, vektör dosyası olarak.\n\nDosya: SVG\nKullanım: kişisel",
    category: "dijital",
    priceMinor: 4_900,
    image: "duvarkagidi",
    file: { name: "duvar-kagidi.svg", source: "duvarkagidi.svg" },
  },
];

const days = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const plannerHtml = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>Haftalık planlayıcı</title>
<style>@page{size:A4 landscape;margin:12mm}body{font:14px sans-serif}main{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;height:170mm}section{border:1px solid #17493f;padding:8px}</style>
<h1>Hafta: ____ / ____</h1><main>${days.map((day) => `<section><b>${day}</b></section>`).join("")}</main></html>`;

/** Demo files are written only to local private storage. */
async function saveDemoFile(key: string, source: string) {
  const bytes =
    source === "planner" ? plannerHtml : await readFile(path.join("public", "demo", source));
  const target = path.join(".data", "storage", "private", key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

async function main() {
  const categoryIds = new Map<string, string>();
  for (const [position, category] of categories.entries()) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      create: { ...category, position },
      update: {},
    });
    categoryIds.set(category.slug, saved.id);
  }

  const localFiles = process.env.STORAGE_PROVIDER === "local";
  // Oldest first, so "newest" follows the order of the list above.
  for (const [index, product] of [...products].reverse().entries()) {
    const digital = product.file !== undefined;
    const fileKey = product.file && localFiles ? `demo/${product.file.name}` : null;
    if (product.file && fileKey) await saveDemoFile(fileKey, product.file.source);
    await prisma.product.upsert({
      where: { slug: product.slug },
      update: {},
      create: {
        slug: product.slug,
        sku: product.sku,
        name: product.name,
        summary: product.summary,
        description: product.description,
        searchText: buildSearchText(product),
        type: digital ? "DIGITAL" : "PHYSICAL",
        // Without its file a digital product cannot be delivered.
        status: digital && !fileKey ? "DRAFT" : "ACTIVE",
        isFeatured: product.featured ?? false,
        priceMinor: product.priceMinor,
        compareAtMinor: product.compareAtMinor ?? null,
        trackInventory: !digital,
        stock: product.stock ?? 0,
        digitalFileKey: fileKey,
        digitalFileName: product.file?.name ?? null,
        categoryId: categoryIds.get(product.category) ?? null,
        createdAt: new Date(Date.now() - (products.length - index) * 3_600_000),
        images: { create: [{ url: `/demo/${product.image}.svg`, alt: product.name }] },
      },
    });
  }

  await prisma.coupon.upsert({
    where: { code: "HOSGELDIN10" },
    create: { code: "HOSGELDIN10", type: "PERCENTAGE", value: 1_000, perUserLimit: 1 },
    update: {},
  });
  await prisma.coupon.upsert({
    where: { code: "100TL" },
    create: { code: "100TL", type: "FIXED_AMOUNT", value: 10_000, minOrderMinor: 75_000 },
    update: {},
  });

  if (process.env.AUTH_PROVIDER === "mock" && isLocal) {
    for (const [key, account] of Object.entries(MOCK_ACCOUNTS)) {
      const authId = mockAuthId(account.email);
      const role = key === "admin" ? "ADMIN" : "CUSTOMER";
      const user = await prisma.user.upsert({
        where: { authProvider_authId: { authProvider: "MOCK", authId } },
        create: {
          authProvider: "MOCK",
          authId,
          email: account.email,
          fullName: account.name,
          phone: "+905320000000",
          role,
        },
        update: {},
      });
      if (
        role === "CUSTOMER" &&
        (await prisma.address.count({ where: { userId: user.id } })) === 0
      ) {
        await prisma.address.create({
          data: {
            userId: user.id,
            title: "Ev",
            fullName: account.name,
            phone: "+905320000000",
            city: "İstanbul",
            district: "Kadıköy",
            neighborhood: "Caferağa Mah.",
            line1: "Moda Cad. No: 1 D: 4",
            postalCode: "34710",
            isDefault: true,
          },
        });
      }
    }
  }
  console.log(`Seeded ${categories.length} categories, ${products.length} products, 2 coupons.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
