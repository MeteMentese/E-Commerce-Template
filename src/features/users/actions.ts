"use server";

import { revalidatePath } from "next/cache";
import { getAuthGateway } from "@/features/auth/gateway";
import { requireUser } from "@/features/auth/session";
import { getDb } from "@/lib/database/client";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { parseInput, runAction } from "@/lib/utils/action";
import { AppError } from "@/lib/utils/errors";
import { savedAddressSchema } from "@/schemas/address";
import { uuidSchema } from "@/schemas/common";
import { deleteAccountSchema, profileSchema } from "@/schemas/user";
import { deleteAccount, deleteAddress, saveAddress } from "./service";

export async function updateProfileAction(input: unknown) {
  return runAction("updateProfile", async () => {
    const user = await requireUser();
    const data = parseInput(profileSchema, input);
    await getDb().user.update({ where: { id: user.id }, data });
    revalidatePath("/account", "layout");
  });
}

export async function saveAddressAction(id: string | null, input: unknown) {
  return runAction("saveAddress", async () => {
    const user = await requireUser();
    const addressId = id === null ? null : parseInput(uuidSchema, id);
    await saveAddress(user.id, addressId, parseInput(savedAddressSchema, input));
    revalidatePath("/account/addresses");
  });
}

export async function deleteAddressAction(id: string) {
  return runAction("deleteAddress", async () => {
    const user = await requireUser();
    await deleteAddress(user.id, parseInput(uuidSchema, id));
    revalidatePath("/account/addresses");
  });
}

export async function deleteAccountAction(input: unknown) {
  return runAction("deleteAccount", async () => {
    const user = await requireUser();
    await enforceRateLimit("account", user.id);
    const { confirmation, password } = parseInput(deleteAccountSchema, input);
    if (confirmation.trim().toLowerCase() !== user.email.toLowerCase()) {
      throw new AppError("INVALID_INPUT");
    }
    const gateway = getAuthGateway();
    if (await gateway.hasPassword()) await gateway.confirmPassword(user.email, password);
    await deleteAccount(user);
    await gateway.signOut();
  });
}
