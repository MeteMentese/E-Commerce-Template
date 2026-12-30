import { notFound } from "next/navigation";
import { CouponActiveButton, CouponDialog } from "@/components/admin/coupon-dialog";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { isFeatureEnabled } from "@/config/site";
import { listCoupons } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";
import { toZonedDay } from "@/lib/utils/dates";
import { minorToDecimal } from "@/lib/utils/money";

/** 1250 (basis points or kuruş) -> "12,5" */
const toInput = (value: number) =>
  minorToDecimal(value)
    .replace(/\.?0+$/, "")
    .replace(".", ",");

export default async function AdminCouponsPage() {
  await requireAdminPage();
  if (!isFeatureEnabled("coupons")) notFound();
  const [coupons, m, format] = await Promise.all([
    listCoupons(),
    getAdminMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.coupons}>
        <CouponDialog coupon={null} />
      </PageHeader>
      {coupons.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.empty}</p>
      ) : (
        <Table aria-label={m.coupons}>
          <thead>
            <tr>
              <Th>{m.couponCode}</Th>
              <Th className="text-right">{m.couponValue}</Th>
              <Th className="text-right">{m.minOrder}</Th>
              <Th className="text-right">{m.used}</Th>
              <Th>{m.expiresAt}</Th>
              <Th>{m.status}</Th>
              <Th>
                <span className="sr-only">{m.actions}</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((coupon) => (
              <tr key={coupon.id}>
                <Td className="font-medium">{coupon.code}</Td>
                <Td className="text-right whitespace-nowrap">
                  {coupon.type === "PERCENTAGE"
                    ? `%${toInput(coupon.value)}`
                    : format.money(coupon.value)}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {coupon.minOrderMinor > 0 ? format.money(coupon.minOrderMinor) : ""}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {coupon.usedCount}
                  {coupon.usageLimit !== null && ` / ${coupon.usageLimit}`}
                </Td>
                <Td className="whitespace-nowrap">
                  {coupon.expiresAt ? format.day(coupon.expiresAt) : ""}
                </Td>
                <Td>
                  <Badge tone={coupon.isActive ? "success" : "neutral"}>
                    {coupon.isActive ? m.active : m.inactive}
                  </Badge>
                </Td>
                <Td>
                  <div className="flex justify-end gap-4">
                    <CouponDialog
                      coupon={{
                        id: coupon.id,
                        code: coupon.code,
                        type: coupon.type,
                        value: toInput(coupon.value),
                        minOrder: coupon.minOrderMinor > 0 ? toInput(coupon.minOrderMinor) : "",
                        usageLimit: coupon.usageLimit?.toString() ?? "",
                        perUserLimit: coupon.perUserLimit?.toString() ?? "",
                        startsAt: coupon.startsAt ? toZonedDay(coupon.startsAt) : "",
                        expiresAt: coupon.expiresAt ? toZonedDay(coupon.expiresAt) : "",
                        isActive: coupon.isActive,
                      }}
                    />
                    <CouponActiveButton id={coupon.id} isActive={coupon.isActive} />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
