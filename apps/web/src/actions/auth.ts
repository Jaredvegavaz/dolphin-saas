"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ensureDemoUserCredential } from "@/lib/demo-auth";
import { clearOperatorCookie } from "@/lib/operator-pin";
import { getOnboardingStatusForUser } from "@/lib/session";
import { clearStaffSessionCookie } from "@/lib/staff-session-cookies";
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
  await ensureDemoUserCredential(email);

  try {
    const response = await auth.api.signInEmail({
      body: { email, password },
      headers: await headers(),
    });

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

  const { fullName, email, password } = parsed.data;

  try {
    await auth.api.signUpEmail({
      body: {
        name: fullName,
        email,
        password,
      },
      headers: await headers(),
    });

    await clearStaffSessionCookie();
    await clearOperatorCookie();

    return {
      ok: true,
      redirectTo: "/onboarding",
    };
  } catch (error) {
    if (error instanceof APIError) {
      const message = error.message.toLowerCase();
      if (message.includes("already") || message.includes("exist")) {
        return {
          ok: false,
          error: "Ya existe una cuenta registrada con ese correo",
        };
      }
      return {
        ok: false,
        error: "No pudimos crear tu cuenta. Revisa los datos e intenta de nuevo.",
      };
    }
    return {
      ok: false,
      error: "Ocurrió un error inesperado al crear tu cuenta.",
    };
  }
}

export async function signOutAction(): Promise<void> {
  await clearOperatorCookie();
  await clearStaffSessionCookie();
  await auth.api.signOut({
    headers: await headers(),
  }).catch(() => undefined);
  redirect("/login");
}
