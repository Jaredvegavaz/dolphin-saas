"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  LOGIN_ADDRESS_LIMIT,
  LOGIN_LIMIT,
  REGISTER_LIMIT,
  takeAttempt,
} from "@/lib/attempt-limit";
import { DOLPHIN_APPS } from "@/lib/apps";
import { auth } from "@/lib/auth";
import { extractClientIp } from "@/lib/client-ip";
import { ensureDemoUserCredential } from "@/lib/demo-auth";
import { signInPathFor } from "@/lib/device";
import { readDeviceMemory } from "@/lib/device-cookie";
import { clearOperatorCookie } from "@/lib/operator-pin";
import { claimRegistrationInvitation } from "@/lib/registration-invitation";
import { getOnboardingStatusForUser } from "@/lib/session";
import { clearStaffSessionCookie, readStaffSessionCookie } from "@/lib/staff-session-cookies";
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@/schemas/auth";

export type AuthActionResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

export async function signInWithEmailAction(
  rawInput: LoginInput,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa tus credenciales",
    };
  }

  const { email, password } = parsed.data;
  const requestHeaders = await headers();
  const clientIp = extractClientIp(requestHeaders);
  const addressAttempt = takeAttempt(LOGIN_ADDRESS_LIMIT, clientIp);
  if (!addressAttempt.ok) return addressAttempt;
  const attempt = takeAttempt(LOGIN_LIMIT, `${email}:${clientIp}`);
  if (!attempt.ok) return attempt;

  await ensureDemoUserCredential(email);

  try {
    const response = await auth.api.signInEmail({
      body: { email, password },
      headers: requestHeaders,
    });
    attempt.refund();
    addressAttempt.refund();

    await clearStaffSessionCookie();
    await clearOperatorCookie();

    const status = await getOnboardingStatusForUser(response.user.id);
    return {
      ok: true,
      redirectTo: status.hasCompletedOrg ? "/app" : "/onboarding",
    };
  } catch (error) {
    if (error instanceof APIError) {
      return {
        ok: false,
        error: "Correo o contraseña incorrectos",
      };
    }
    return {
      ok: false,
      error: "No se pudo iniciar sesión. Intenta de nuevo.",
    };
  }
}

export async function registerWithEmailAction(
  rawInput: RegisterInput,
): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos ingresados",
    };
  }

  const { fullName, email, password, invitationCode } = parsed.data;
  const requestHeaders = await headers();
  const attempt = takeAttempt(REGISTER_LIMIT, extractClientIp(requestHeaders));
  if (!attempt.ok) return attempt;

  const invitation = await claimRegistrationInvitation(invitationCode, email).catch(
    () => null,
  );
  if (!invitation) {
    return {
      ok: false,
      error:
        "El código no es válido para ese correo, ya se usó o venció. Revisa que el correo sea el mismo de tu solicitud.",
    };
  }

  try {
    await auth.api.signUpEmail({
      body: {
        name: fullName,
        email,
        password,
      },
      headers: requestHeaders,
    });
  } catch (error) {
    await invitation.release().catch(() => undefined);
    return describeRegistrationError(error);
  }

  await clearStaffSessionCookie();
  await clearOperatorCookie();
  return { ok: true, redirectTo: "/onboarding" };
}

function describeRegistrationError(error: unknown): AuthActionResult {
  if (error instanceof APIError) {
    const message = error.message.toLowerCase();
    if (message.includes("already") || message.includes("exist")) {
      return { ok: false, error: "Ya existe una cuenta registrada con ese correo" };
    }
    return {
      ok: false,
      error: "No pudimos crear tu cuenta. Revisa los datos e intenta de nuevo.",
    };
  }
  return { ok: false, error: "Ocurrió un error inesperado al crear tu cuenta." };
}

export async function signOutAction(): Promise<void> {
  const wasPinSession = Boolean(await readStaffSessionCookie());
  const device = await readDeviceMemory();
  await clearOperatorCookie();
  await clearStaffSessionCookie();
  await auth.api.signOut({
    headers: await headers(),
  }).catch(() => undefined);
  if (device?.use) redirect(signInPathFor(DOLPHIN_APPS[device.use].path));
  redirect(device && wasPinSession ? `/acceso/${device.slug}` : "/login");
}
