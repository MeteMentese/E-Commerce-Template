import "server-only";
import { siteConfig, type Locale } from "@/config/site";
import type { EmailMessageModel } from "@/generated/prisma/models";
import { getDb } from "@/lib/database/client";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/security/logger";
import { formatMoney } from "@/lib/utils/money";
import { createEmailProvider } from "./providers";
import {
  orderConfirmationEmail,
  paymentConfirmationEmail,
  refundConfirmationEmail,
  shippingConfirmationEmail,
  welcomeEmail,
  type OrderEmailData,
  type RenderedEmail,
} from "./templates";

const MAX_ATTEMPTS = 5;
const STUCK_AFTER_MS = 10 * 60 * 1000;

async function loadOrder(orderId: string, locale: Locale) {
  const order = await getDb().order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: true, payments: true, refunds: true },
  });
  const money = (minor: number) => formatMoney(minor, order.currency, siteConfig.locales[locale]);
  const data: OrderEmailData = {
    number: order.number,
    name: order.customerName,
    url: `${getEnv().APP_URL}/account/orders/${order.id}`,
    items: order.items.map((item) => ({
      name: item.productName,
      quantity: item.quantity,
      total: money(item.subtotalMinor),
    })),
    subtotal: money(order.subtotalMinor),
    discount: order.discountMinor > 0 ? money(order.discountMinor) : null,
    shipping: order.requiresShipping ? money(order.shippingMinor) : null,
    total: money(order.totalMinor),
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    simulated: order.payments.some((payment) => payment.provider === "mock"),
  };
  return { order, data, money };
}

async function renderMessage(message: EmailMessageModel): Promise<RenderedEmail> {
  const locale: Locale = message.locale === "en" ? "en" : "tr";
  const data = message.data as Record<string, string>;
  if (message.template === "welcome") {
    return welcomeEmail(locale, { name: data.name ?? "", url: `${getEnv().APP_URL}/account` });
  }
  const { order, data: view, money } = await loadOrder(data.orderId ?? "", locale);
  switch (message.template) {
    case "orderConfirmation":
      return orderConfirmationEmail(locale, view);
    case "paymentConfirmation": {
      const payment = order.payments.find((p) => p.id === data.paymentId);
      return paymentConfirmationEmail(locale, {
        ...view,
        amount: money(payment?.amountMinor ?? order.totalMinor),
        reference: payment?.providerPaymentId ?? "",
      });
    }
    case "shippingConfirmation":
      return shippingConfirmationEmail(locale, view);
    case "refundConfirmation": {
      const refund = order.refunds.find((r) => r.id === data.refundId);
      return refundConfirmationEmail(locale, { ...view, amount: money(refund?.amountMinor ?? 0) });
    }
    default:
      throw new Error("Unknown email template");
  }
}

/**
 * Sends queued emails. Rows are claimed with a conditional update, so parallel
 * workers never send the same one. A failure never affects the order.
 */
export async function flushEmails(limit = 20): Promise<number> {
  const db = getDb();
  const provider = createEmailProvider(getEnv());
  const claimable = {
    attempts: { lt: MAX_ATTEMPTS },
    OR: [
      { status: { in: ["PENDING" as const, "FAILED" as const] } },
      { status: "SENDING" as const, updatedAt: { lt: new Date(Date.now() - STUCK_AFTER_MS) } },
    ],
  };
  const messages = await db.emailMessage.findMany({
    where: claimable,
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0;
  for (const message of messages) {
    const claim = await db.emailMessage.updateMany({
      where: { id: message.id, ...claimable },
      data: { status: "SENDING", attempts: { increment: 1 } },
    });
    if (claim.count === 0) continue;
    try {
      const rendered = await renderMessage(message);
      await provider.send({ ...rendered, id: message.id, to: message.recipient });
      await db.emailMessage.update({
        where: { id: message.id },
        data: { status: "SENT", sentAt: new Date(), lastError: null },
      });
      sent += 1;
    } catch (error) {
      logger.error("email.failed", { emailId: message.id, template: message.template, error });
      await db.emailMessage.update({
        where: { id: message.id },
        data: {
          status: "FAILED",
          lastError: error instanceof Error ? error.message.slice(0, 80) : "UNKNOWN",
        },
      });
    }
  }
  return sent;
}

/** For `after()`: errors are logged, never thrown. */
export async function flushEmailsSafely() {
  try {
    await flushEmails();
  } catch (error) {
    logger.error("email.flush_failed", { error });
  }
}
