import { paymentCallbackResponse } from "@/lib/payments/routes";

export function POST(request: Request) {
  return paymentCallbackResponse("iyzico", request);
}
