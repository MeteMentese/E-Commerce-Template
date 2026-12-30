import { paymentWebhookResponse } from "@/lib/payments/routes";

export function POST(request: Request) {
  return paymentWebhookResponse("iyzico", request);
}
