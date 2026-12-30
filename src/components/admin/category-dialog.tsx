"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { deleteCategoryAction, saveCategoryAction } from "@/features/admin/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useAdminMessages, useI18n } from "@/i18n/client";
import { fill, slugify } from "@/lib/utils/text";
import { categoryFormSchema, type CategoryFormInput } from "@/schemas/admin";

type Category = CategoryFormInput & { id: string };

export function CategoryDialog({ category }: { category: Category | null }) {
  const m = useAdminMessages();
  const { m: shop } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {category ? (
          <Button variant="link" size="inline">
            {shop.common.edit}
          </Button>
        ) : (
          <Button>{m.newCategory}</Button>
        )}
      </DialogTrigger>
      <DialogContent title={category ? m.editCategory : m.newCategory}>
        <CategoryForm category={category} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({ category, onSaved }: { category: Category | null; onSaved: () => void }) {
  const m = useAdminMessages();
  const { m: shop, errorText } = useI18n();
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormInput>({
    // The server parses the raw input itself, so send it unchanged.
    resolver: zodResolver(categoryFormSchema, undefined, { raw: true }) as never,
    defaultValues: category ?? {
      name: "",
      slug: "",
      description: "",
      position: "0",
      isActive: true,
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(async (values) => {
        const result = await saveCategoryAction(category?.id ?? null, values);
        if (result.ok) {
          toast.success(shop.common.saved);
          onSaved();
          return;
        }
        applyServerErrors(result, setError);
        toast.error(errorText(result.code));
      })}
    >
      <Field label={m.name} error={errors.name?.message}>
        {(control) => (
          <Input
            {...control}
            {...register("name", {
              onBlur: () => {
                if (!getValues("slug")) setValue("slug", slugify(getValues("name")));
              },
            })}
          />
        )}
      </Field>
      <Field label={m.slug} error={errors.slug?.message}>
        {(control) => <Input {...control} {...register("slug")} />}
      </Field>
      <Field label={m.description} error={errors.description?.message} optional>
        {(control) => <Textarea {...control} {...register("description")} />}
      </Field>
      <Field label={m.position} error={errors.position?.message}>
        {(control) => <Input {...control} {...register("position")} inputMode="numeric" />}
      </Field>
      <CheckboxField label={m.active}>
        {(control) => <Checkbox {...control} {...register("isActive")} />}
      </CheckboxField>
      <Button type="submit" pending={isSubmitting} className="justify-self-end">
        {shop.common.save}
      </Button>
    </form>
  );
}

export function DeleteCategoryButton(props: { id: string; name: string; count: number }) {
  const m = useAdminMessages();
  const { m: shop } = useI18n();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="link" size="inline">
          {shop.common.delete}
        </Button>
      }
      title={m.deleteCategory}
      body={fill(m.deleteCategoryBody, { name: props.name, count: props.count })}
      confirmLabel={m.deleteCategory}
      successMessage={shop.common.saved}
      action={() => deleteCategoryAction(props.id)}
    />
  );
}
