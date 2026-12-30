import { ProfileForm } from "@/components/account/profile-form";
import { requireUserPage } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";
import { formatTurkishPhone } from "@/schemas/common";

export default async function ProfilePage() {
  const user = await requireUserPage("/account/profile");
  const m = await getMessages();
  return (
    <>
      <h1 className="mb-8 text-3xl">{m.account.profile}</h1>
      <ProfileForm
        fullName={user.fullName}
        phone={formatTurkishPhone(user.phone ?? "")}
        email={user.email}
      />
    </>
  );
}
