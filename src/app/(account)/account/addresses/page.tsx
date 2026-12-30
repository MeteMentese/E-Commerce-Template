import { AddressBook } from "@/components/account/address-book";
import { requireUserPage } from "@/features/auth/session";
import { listAddresses } from "@/features/users/service";
import { getMessages } from "@/i18n/server";
import { formatTurkishPhone } from "@/schemas/common";

export default async function AddressesPage() {
  const user = await requireUserPage("/account/addresses");
  const [addresses, m] = await Promise.all([listAddresses(user.id), getMessages()]);
  return (
    <>
      <h1 className="mb-8 text-3xl">{m.account.addresses}</h1>
      <AddressBook
        addresses={addresses.map((a) => ({
          id: a.id,
          title: a.title,
          fullName: a.fullName,
          phone: formatTurkishPhone(a.phone),
          city: a.city,
          district: a.district,
          neighborhood: a.neighborhood,
          line1: a.line1,
          postalCode: a.postalCode,
          isDefault: a.isDefault,
        }))}
      />
    </>
  );
}
