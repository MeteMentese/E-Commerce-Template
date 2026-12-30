import type { Prisma } from "@/generated/prisma/client";
import { formatAddressLines } from "@/schemas/address";
import { formatTurkishPhone } from "@/schemas/common";

type Snapshot = {
  fullName?: string;
  phone?: string;
  city?: string;
  district?: string;
  neighborhood?: string;
  line1?: string;
  postalCode?: string;
  companyName?: string;
  taxOffice?: string;
  taxNumber?: string;
};

/** Formats a saved address or an order's address snapshot the Turkish way. */
export function AddressBlock({ address }: { address: Snapshot | Prisma.JsonValue | null }) {
  if (!address || typeof address !== "object" || Array.isArray(address)) return null;
  const a = address as Snapshot;
  return (
    <address className="leading-relaxed not-italic">
      {a.companyName && (
        <>
          {a.companyName}
          <br />
          {[a.taxOffice, a.taxNumber].filter(Boolean).join(" ")}
          <br />
        </>
      )}
      {a.fullName}
      <br />
      {formatAddressLines({
        neighborhood: a.neighborhood ?? "",
        line1: a.line1 ?? "",
        postalCode: a.postalCode ?? "",
        district: a.district ?? "",
        city: a.city ?? "",
      }).map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
      {a.phone && formatTurkishPhone(a.phone)}
    </address>
  );
}
