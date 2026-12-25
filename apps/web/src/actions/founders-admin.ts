"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@dolphin/db";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { issueRegistrationInvitation } from "@/lib/registration-invitation";
import {
  founderStatusSchema,
  inviteFounderSchema,
  type FounderStatusInput,
  type InviteFounderInput,
} from "@/schemas/founders";

type Failure = { ok: false; error: string };

const NOT_ALLOWED: Failure = { ok: false, error: "No tienes permiso para hacer esto" };

export async function inviteFounderAction(
  rawInput: InviteFounderInput,
): Promise<{ ok: true; email: string; code: string } | Failure> {
  const parsed = inviteFounderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Correo inválido" };
  }
  if (!(await getPlatformAdmin())) return NOT_ALLOWED;

  const { email } = parsed.data;
  try {
    const account = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (account) return { ok: false, error: "Ese correo ya tiene una cuenta en Dolphin" };

    const code = await issueRegistrationInvitation(email);
    await prisma.founderApplication.updateMany({ where: { email }, data: { status: "INVITED" } });
    revalidatePath("/admin/socios");
    return { ok: true, email, code };
  } catch {
    return { ok: false, error: "No pudimos crear el código. Intenta de nuevo." };
  }
}

export async function setFounderStatusAction(
  rawInput: FounderStatusInput,
): Promise<{ ok: true } | Failure> {
  const parsed = founderStatusSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: "Solicitud inválida" };
  if (!(await getPlatformAdmin())) return NOT_ALLOWED;

  try {
    await prisma.founderApplication.updateMany({
      where: { id: parsed.data.applicationId },
      data: { status: parsed.data.status },
    });
    revalidatePath("/admin/socios");
    return { ok: true };
  } catch {
    return { ok: false, error: "No pudimos guardar el cambio. Intenta de nuevo." };
  }
}
