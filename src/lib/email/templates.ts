import type { Locale } from "@/config/site";
import { siteConfig } from "@/config/site";
import { fill } from "@/lib/utils/text";

/**
 * Plain, table-free HTML that renders everywhere, plus a text version. Every
 * value goes through `escapeHtml`. Verification and password emails are sent by
 * Supabase Auth, not from here.
 */
export type RenderedEmail = { subject: string; html: string; text: string };

type Row = { label: string; value: string; strong?: boolean };
type Body = {
  subject: string;
  heading: string;
  paragraphs: string[];
  rows?: Row[];
  action?: { label: string; url: string };
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const copy = {
  tr: {
    welcomeSubject: "{site} hesabınız hazır",
    welcomeHeading: "Hesabınız hazır",
    welcomeBody:
      "Siparişlerinizi takip edebilir, adreslerinizi kaydedebilir ve satın aldığınız dosyaları indirebilirsiniz.",
    welcomeAction: "Hesabınıza gidin",
    orderSubject: "Siparişinizi aldık: {number}",
    orderHeading: "Siparişinizi aldık",
    orderBody: "Siparişiniz onaylandı. Ayrıntılar aşağıda.",
    orderAction: "Siparişi görüntüleyin",
    paymentSubject: "Ödemeniz onaylandı: {number}",
    paymentHeading: "Ödemeniz onaylandı",
    paymentBody: "{amount} tutarındaki ödemeniz onaylandı. Bu e-posta fatura yerine geçmez.",
    shippingSubject: "Siparişiniz kargoda: {number}",
    shippingHeading: "Siparişiniz yola çıktı",
    shippingBody: "Siparişiniz kargoya verildi.",
    refundSubject: "İadeniz yapıldı: {number}",
    refundHeading: "İadeniz yapıldı",
    refundBody:
      "{amount} iade edildi. Tutarın hesabınıza geçmesi bankanıza göre birkaç iş günü sürebilir.",
    greeting: "Merhaba {name},",
    subtotal: "Ara toplam",
    discount: "İndirim",
    shipping: "Kargo",
    tax: "KDV",
    total: "Toplam",
    carrier: "Kargo firması",
    tracking: "Takip numarası",
    payment: "Ödeme referansı",
    simulated: "Bu bir test siparişidir. Gerçek bir ödeme alınmadı.",
  },
  en: {
    welcomeSubject: "Your {site} account is ready",
    welcomeHeading: "Your account is ready",
    welcomeBody: "You can track orders, save addresses and download the files you buy.",
    welcomeAction: "Go to your account",
    orderSubject: "We received your order: {number}",
    orderHeading: "We received your order",
    orderBody: "Your order is confirmed. Here are the details.",
    orderAction: "View order",
    paymentSubject: "Payment confirmed: {number}",
    paymentHeading: "Payment confirmed",
    paymentBody: "Your payment of {amount} was confirmed. This email is not an invoice.",
    shippingSubject: "Your order has shipped: {number}",
    shippingHeading: "Your order is on its way",
    shippingBody: "Your order was handed to the carrier.",
    refundSubject: "Refund issued: {number}",
    refundHeading: "Refund issued",
    refundBody:
      "{amount} was refunded. Depending on your bank it can take a few working days to arrive.",
    greeting: "Hello {name},",
    subtotal: "Subtotal",
    discount: "Discount",
    shipping: "Shipping",
    tax: "VAT",
    total: "Total",
    carrier: "Carrier",
    tracking: "Tracking number",
    payment: "Payment reference",
    simulated: "This is a test order. No real payment was taken.",
  },
} satisfies Record<Locale, Record<string, string>>;

export type OrderEmailData = {
  number: string;
  name: string;
  url: string;
  items: { name: string; quantity: number; total: string }[];
  subtotal: string;
  discount: string | null;
  shipping: string | null;
  total: string;
  carrier: string | null;
  trackingNumber: string | null;
  simulated: boolean;
};

function render(body: Body, locale: Locale): RenderedEmail {
  const rows = body.rows ?? [];
  const html = `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(body.subject)}</title></head>
<body style="margin:0;padding:24px;background:#eef1ef;font-family:Arial,Helvetica,sans-serif;color:#18211e">
<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px;border-radius:4px">
<p style="margin:0 0 24px;font-weight:bold">${escapeHtml(siteConfig.name)}</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${escapeHtml(body.heading)}</h1>
${body.paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(p)}</p>`).join("\n")}
${
  rows.length > 0
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:8px 0 24px">${rows
        .map(
          (row) =>
            `<tr><td style="padding:8px 0;border-top:1px solid #d5dcd8;${row.strong ? "font-weight:bold" : ""}">${escapeHtml(row.label)}</td><td style="padding:8px 0;border-top:1px solid #d5dcd8;text-align:right;${row.strong ? "font-weight:bold" : ""}">${escapeHtml(row.value)}</td></tr>`,
        )
        .join("")}</table>`
    : ""
}
${body.action ? `<p style="margin:0"><a href="${escapeHtml(body.action.url)}" style="display:inline-block;background:#17493f;color:#ffffff;padding:12px 20px;border-radius:4px;text-decoration:none">${escapeHtml(body.action.label)}</a></p>` : ""}
</div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#56635e">${escapeHtml(siteConfig.contact.legalName)}, ${escapeHtml(siteConfig.contact.address)}, ${escapeHtml(siteConfig.contact.email)}</p>
</body></html>`;
  const text = [
    body.heading,
    ...body.paragraphs,
    rows.map((row) => `${row.label}: ${row.value}`).join("\n"),
    body.action ? `${body.action.label}: ${body.action.url}` : "",
    siteConfig.name,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject: body.subject, html, text };
}

export function welcomeEmail(locale: Locale, data: { name: string; url: string }): RenderedEmail {
  const m = copy[locale];
  return render(
    {
      subject: fill(m.welcomeSubject, { site: siteConfig.name }),
      heading: m.welcomeHeading,
      paragraphs: [...(data.name ? [fill(m.greeting, { name: data.name })] : []), m.welcomeBody],
      action: { label: m.welcomeAction, url: data.url },
    },
    locale,
  );
}

function orderEmail(
  locale: Locale,
  data: OrderEmailData,
  content: { subject: string; heading: string; paragraphs: string[]; rows: Row[] },
) {
  const m = copy[locale];
  return render(
    {
      ...content,
      subject: fill(content.subject, { number: data.number }),
      paragraphs: [
        fill(m.greeting, { name: data.name }),
        ...content.paragraphs,
        ...(data.simulated ? [m.simulated] : []),
      ],
      action: { label: m.orderAction, url: data.url },
    },
    locale,
  );
}

export function orderConfirmationEmail(locale: Locale, data: OrderEmailData) {
  const m = copy[locale];
  return orderEmail(locale, data, {
    subject: m.orderSubject,
    heading: m.orderHeading,
    paragraphs: [m.orderBody],
    rows: [
      ...data.items.map((item) => ({
        label: `${item.name} × ${item.quantity}`,
        value: item.total,
      })),
      { label: m.subtotal, value: data.subtotal },
      ...(data.discount ? [{ label: m.discount, value: `-${data.discount}` }] : []),
      ...(data.shipping ? [{ label: m.shipping, value: data.shipping }] : []),
      { label: m.total, value: data.total, strong: true },
    ],
  });
}

export function paymentConfirmationEmail(
  locale: Locale,
  data: OrderEmailData & { amount: string; reference: string },
) {
  const m = copy[locale];
  return orderEmail(locale, data, {
    subject: m.paymentSubject,
    heading: m.paymentHeading,
    paragraphs: [fill(m.paymentBody, { amount: data.amount })],
    rows: [
      { label: m.payment, value: data.reference },
      { label: m.total, value: data.amount, strong: true },
    ],
  });
}

export function shippingConfirmationEmail(locale: Locale, data: OrderEmailData) {
  const m = copy[locale];
  return orderEmail(locale, data, {
    subject: m.shippingSubject,
    heading: m.shippingHeading,
    paragraphs: [m.shippingBody],
    rows: [
      ...(data.carrier ? [{ label: m.carrier, value: data.carrier }] : []),
      ...(data.trackingNumber ? [{ label: m.tracking, value: data.trackingNumber }] : []),
    ],
  });
}

export function refundConfirmationEmail(locale: Locale, data: OrderEmailData & { amount: string }) {
  const m = copy[locale];
  return orderEmail(locale, data, {
    subject: m.refundSubject,
    heading: m.refundHeading,
    paragraphs: [fill(m.refundBody, { amount: data.amount })],
    rows: [],
  });
}
