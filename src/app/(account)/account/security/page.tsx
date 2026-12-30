import { DeleteAccount } from "@/components/account/delete-account";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { Alert } from "@/components/ui/alert";
import { getAuthGateway } from "@/features/auth/gateway";
import { requireUserPage } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";

export default async function SecurityPage() {
  const user = await requireUserPage("/account/security");
  const m = await getMessages();
  const mock = getEnv().AUTH_PROVIDER === "mock";
  const hasPassword = await getAuthGateway().hasPassword();
  return (
    <div className="grid max-w-xl gap-14">
      <h1 className="text-3xl">{m.account.security}</h1>
      <section className="grid gap-5">
        <h2 className="text-xl">{m.account.changePassword}</h2>
        {mock ? (
          <Alert tone="warning">{m.account.mockSecurity}</Alert>
        ) : (
          <>
            {!hasPassword && <p>{m.account.noPassword}</p>}
            <NewPasswordForm />
          </>
        )}
      </section>
      <section className="grid justify-items-start gap-5 border-t pt-8">
        <h2 className="text-xl">{m.account.deleteTitle}</h2>
        {user.role === "ADMIN" ? (
          <p>{m.account.adminDelete}</p>
        ) : (
          <>
            <p>{m.account.deleteBody}</p>
            <DeleteAccount email={user.email} hasPassword={hasPassword} />
          </>
        )}
      </section>
    </div>
  );
}
