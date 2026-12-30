"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const DELAYS = [1500, 2000, 3000, 4000, 5000, 8000, 10_000, 15_000, 20_000, 30_000];

/** Refreshes the page once the server has settled the payment. */
export function StatusPoller({
  orderId,
  paymentStatus,
}: {
  orderId: string;
  paymentStatus: string;
}) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let attempt = 0;
    const next = () => {
      const delay = DELAYS[attempt];
      if (delay !== undefined) timer = setTimeout(check, delay);
      attempt += 1;
    };
    const check = async () => {
      try {
        const response = await fetch(`/api/orders/${orderId}/status`, { cache: "no-store" });
        const result = (await response.json()) as { ok: boolean; data?: { paymentStatus: string } };
        if (result.ok && result.data?.paymentStatus !== paymentStatus) {
          router.refresh();
          return;
        }
      } catch {
        // Try again after the next delay.
      }
      next();
    };
    next();
    return () => clearTimeout(timer);
  }, [orderId, paymentStatus, router]);
  return null;
}
