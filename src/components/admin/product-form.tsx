"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { ProductImage } from "@/components/products/product-image";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import {
  saveProductAction,
  uploadDigitalFileAction,
  uploadProductImageAction,
} from "@/features/admin/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useAdminMessages, useI18n } from "@/i18n/client";
import type { ActionResult } from "@/lib/utils/errors";
import { slugify } from "@/lib/utils/text";
import { productFormSchema, type ProductFormInput } from "@/schemas/admin";

const MAX_BYTES = 4 * 1024 * 1024;

export function ProductForm(props: {
  product: (ProductFormInput & { id: string }) | null;
  categories: { id: string; name: string }[];
  types: ("PHYSICAL" | "DIGITAL")[];
}) {
  const m = useAdminMessages();
  const { m: shop, errorText } = useI18n();
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput>({
    resolver: zodResolver(productFormSchema, undefined, { raw: true }) as never,
    defaultValues: props.product ?? {
      name: "",
      slug: "",
      sku: "",
      summary: "",
      description: "",
      type: props.types[0] ?? "PHYSICAL",
      status: "DRAFT",
      categoryId: "",
      price: "",
      compareAt: "",
      trackInventory: props.types[0] !== "DIGITAL",
      loadedStock: 0,
      stock: "0",
      isFeatured: false,
      digitalFileKey: "",
      digitalFileName: "",
      images: [],
    },
  });
  const images = useFieldArray({ control, name: "images" });
  const type = useWatch({ control, name: "type" });
  const trackInventory = useWatch({ control, name: "trackInventory" });
  const digitalFileKey = useWatch({ control, name: "digitalFileKey" });

  return (
    <form
      noValidate
      className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_20rem]"
      onSubmit={handleSubmit(async (values) => {
        const result = await saveProductAction(props.product?.id ?? null, values);
        if (!result.ok) {
          applyServerErrors(result, setError);
          toast.error(errorText(result.code));
          return;
        }
        toast.success(m.productSaved);
        router.push("/admin/products");
      })}
    >
      <div className="grid content-start gap-5">
        <Field label={m.name} error={errors.name?.message}>
          {(field) => (
            <Input
              {...field}
              {...register("name", {
                onBlur: () => {
                  if (!getValues("slug")) setValue("slug", slugify(getValues("name")));
                },
              })}
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={m.slug} error={errors.slug?.message} hint={m.slugHint}>
            {(field) => <Input {...field} {...register("slug")} />}
          </Field>
          <Field label={m.sku} error={errors.sku?.message}>
            {(field) => <Input {...field} {...register("sku")} />}
          </Field>
        </div>
        <Field label={m.summary} error={errors.summary?.message} optional>
          {(field) => <Input {...field} {...register("summary")} maxLength={200} />}
        </Field>
        <Field label={m.description} error={errors.description?.message} optional>
          {(field) => <Textarea {...field} {...register("description")} className="min-h-44" />}
        </Field>

        <section className="grid gap-4 border-t pt-6">
          <div>
            <h2 className="text-lg">{m.images}</h2>
            <p className="text-sm text-muted-foreground">{m.imagesHint}</p>
          </div>
          <ul className="grid gap-4">
            {images.fields.map((image, index) => (
              <li key={image.id} className="grid grid-cols-[5rem_1fr] items-center gap-4">
                <ProductImage src={image.url} alt="" sizes="80px" />
                <div className="grid gap-2">
                  <Field label={m.imageAlt} optional>
                    {(field) => <Input {...field} {...register(`images.${index}.alt`)} />}
                  </Field>
                  <div className="flex gap-5">
                    {index > 0 && (
                      <Button variant="link" size="inline" onClick={() => images.move(index, 0)}>
                        {m.makeCover}
                      </Button>
                    )}
                    <Button variant="link" size="inline" onClick={() => images.remove(index)}>
                      {shop.common.remove}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {images.fields.length < 8 && (
            <UploadButton
              accept="image/jpeg,image/png,image/webp,image/avif"
              upload={uploadProductImageAction}
              onUploaded={({ url }) => images.append({ url, alt: getValues("name") })}
            >
              {m.uploadImage}
            </UploadButton>
          )}
        </section>

        {type === "DIGITAL" && (
          <section className="grid gap-4 border-t pt-6">
            <div>
              <h2 className="text-lg">{m.digitalFile}</h2>
              <p className="text-sm text-muted-foreground">{m.digitalFileHint}</p>
            </div>
            <UploadButton
              upload={uploadDigitalFileAction}
              onUploaded={({ key, fileName }) => {
                setValue("digitalFileKey", key, { shouldValidate: true });
                setValue("digitalFileName", fileName);
              }}
            >
              {m.uploadFile}
            </UploadButton>
            <Field label={m.fileKey} error={errors.digitalFileKey?.message}>
              {(field) => <Input {...field} {...register("digitalFileKey")} />}
            </Field>
            {digitalFileKey && (
              <Field label={m.fileName} error={errors.digitalFileName?.message} optional>
                {(field) => <Input {...field} {...register("digitalFileName")} />}
              </Field>
            )}
          </section>
        )}
      </div>

      <div className="grid content-start gap-5">
        <Field label={m.status}>
          {(field) => (
            <Select {...field} {...register("status")}>
              {(["DRAFT", "ACTIVE", "ARCHIVED"] as const).map((status) => (
                <option key={status} value={status}>
                  {m.productStatus[status]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={m.type}>
          {(field) => (
            <Select
              {...field}
              {...register("type", {
                onChange: (event: { target: { value: string } }) =>
                  setValue("trackInventory", event.target.value === "PHYSICAL"),
              })}
            >
              {props.types.map((value) => (
                <option key={value} value={value}>
                  {m.productType[value]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={m.category}>
          {(field) => (
            <Select {...field} {...register("categoryId")}>
              <option value="">{m.noCategory}</option>
              {props.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={m.price} error={errors.price?.message}>
          {(field) => <Input {...field} {...register("price")} inputMode="decimal" />}
        </Field>
        <Field
          label={m.compareAt}
          error={errors.compareAt?.message}
          hint={m.compareAtHint}
          optional
        >
          {(field) => <Input {...field} {...register("compareAt")} inputMode="decimal" />}
        </Field>
        <CheckboxField label={m.trackInventory}>
          {(field) => <Checkbox {...field} {...register("trackInventory")} />}
        </CheckboxField>
        {trackInventory && (
          <Field label={m.stock} error={errors.stock?.message} hint={m.stockHint}>
            {(field) => <Input {...field} {...register("stock")} inputMode="numeric" />}
          </Field>
        )}
        <CheckboxField label={m.featured}>
          {(field) => <Checkbox {...field} {...register("isFeatured")} />}
        </CheckboxField>
        <Button type="submit" size="lg" pending={isSubmitting}>
          {shop.common.save}
        </Button>
      </div>
    </form>
  );
}

function UploadButton<T>(props: {
  accept?: string;
  upload: (form: FormData) => Promise<ActionResult<T>>;
  onUploaded: (data: T) => void;
  children: ReactNode;
}) {
  const m = useAdminMessages();
  const { errorText } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={props.accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > MAX_BYTES) {
            toast.error(errorText("FILE_TOO_LARGE"));
            return;
          }
          setBusy(true);
          const form = new FormData();
          form.set("file", file);
          try {
            const result = await props.upload(form);
            if (result.ok) props.onUploaded(result.data);
            else toast.error(errorText(result.code));
          } catch {
            toast.error(errorText("UNEXPECTED"));
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button variant="outline" pending={busy} onClick={() => input.current?.click()}>
        {busy ? m.uploading : props.children}
      </Button>
    </div>
  );
}
