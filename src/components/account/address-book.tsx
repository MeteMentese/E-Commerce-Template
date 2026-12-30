"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { AddressFields } from "@/components/checkout/address-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input } from "@/components/ui/input";
import { deleteAddressAction, saveAddressAction } from "@/features/users/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n/client";
import { fill } from "@/lib/utils/text";
import { savedAddressSchema, type SavedAddressInput } from "@/schemas/address";
import { AddressBlock } from "./address-block";

type Address = SavedAddressInput & { id: string };

export function AddressBook({ addresses }: { addresses: Address[] }) {
  const { m } = useI18n();
  const add = (
    <AddressDialog title={m.account.addAddress} address={null}>
      <Button>{m.account.addAddress}</Button>
    </AddressDialog>
  );
  if (addresses.length === 0) {
    return <EmptyState title={m.account.noAddress}>{add}</EmptyState>;
  }
  return (
    <div className="grid justify-items-start gap-8">
      {add}
      <ul className="grid w-full gap-x-10 border-t md:grid-cols-2">
        {addresses.map((address) => (
          <li key={address.id} className="grid content-between gap-4 border-b py-6">
            <div>
              <h2 className="mb-2 flex items-center gap-3 text-lg">
                {address.title}
                {address.isDefault && <Badge>{m.address.defaultBadge}</Badge>}
              </h2>
              <AddressBlock address={address} />
            </div>
            <div className="flex gap-5">
              <AddressDialog title={m.account.editAddress} address={address}>
                <Button variant="link" size="inline">
                  {m.common.edit}
                </Button>
              </AddressDialog>
              <ConfirmDialog
                trigger={
                  <Button variant="link" size="inline">
                    {m.common.delete}
                  </Button>
                }
                title={m.account.deleteAddress}
                body={fill(m.account.deleteAddressBody, { title: address.title })}
                confirmLabel={m.account.deleteAddress}
                successMessage={m.account.addressDeleted}
                action={() => deleteAddressAction(address.id)}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddressDialog(props: { title: string; address: Address | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.children}</DialogTrigger>
      <DialogContent title={props.title}>
        <AddressForm address={props.address} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddressForm({ address, onSaved }: { address: Address | null; onSaved: () => void }) {
  const { m, errorText } = useI18n();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SavedAddressInput, unknown, z.output<typeof savedAddressSchema>>({
    resolver: zodResolver(savedAddressSchema),
    defaultValues: address ?? {
      title: "",
      fullName: "",
      phone: "",
      city: "",
      district: "",
      neighborhood: "",
      line1: "",
      postalCode: "",
      isDefault: false,
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(async (values) => {
        const result = await saveAddressAction(address?.id ?? null, values);
        if (result.ok) {
          toast.success(m.common.saved);
          onSaved();
          return;
        }
        applyServerErrors(result, setError);
        toast.error(errorText(result.code));
      })}
    >
      <Field label={m.address.title} error={errors.title?.message}>
        {(control) => (
          <Input {...control} {...register("title")} placeholder={m.address.titlePlaceholder} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={m.checkout.fullName} error={errors.fullName?.message}>
          {(control) => <Input {...control} {...register("fullName")} autoComplete="name" />}
        </Field>
        <Field label={m.checkout.phone} error={errors.phone?.message}>
          {(control) => <Input {...control} {...register("phone")} type="tel" autoComplete="tel" />}
        </Field>
      </div>
      <AddressFields
        register={register}
        prefix=""
        section="shipping"
        errorOf={(key) => errors[key]?.message}
      />
      <CheckboxField label={m.address.isDefault}>
        {(control) => <Checkbox {...control} {...register("isDefault")} />}
      </CheckboxField>
      <Button type="submit" pending={isSubmitting} className="justify-self-end">
        {m.common.save}
      </Button>
    </form>
  );
}
