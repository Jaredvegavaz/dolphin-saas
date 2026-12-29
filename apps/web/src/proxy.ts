import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { appForPath, DOLPHIN_APPS } from "./lib/apps";
import { DEVICE_COOKIE_NAME, parseDeviceMemory, signInPathFor } from "./lib/device";
import { OPERATOR_COOKIE_NAME } from "./lib/operator-pin";
import {
  STAFF_SESSION_COOKIE_NAME,
  verifyStaffSessionCookie,
} from "./lib/staff-session";

const AUTH_ROUTES = new Set(["/login", "/registro"]);

function clearPinCookies(response: NextResponse): NextResponse {
  response.cookies.delete(STAFF_SESSION_COOKIE_NAME);
  response.cookies.delete(OPERATOR_COOKIE_NAME);
  return response;
}

/**
 * Each installed icon signs in under its own address (`/pos/entrar`), so the browser never shows
 * its bar on top of the app. It is the PIN screen where the restaurant is known, or the login.
 */
function signInScreen(request: NextRequest, appPath: string): NextResponse {
  const app = appForPath(appPath) ?? "dolphin";
  const device = parseDeviceMemory(request.cookies.get(DEVICE_COOKIE_NAME)?.value);
  if (app === "dolphin" || !device) {
    return NextResponse.rewrite(new URL("/login", request.url));
  }
  const pinUrl = new URL(`/acceso/${device.slug}`, request.url);
  pinUrl.searchParams.set("puesto", app);
  return NextResponse.rewrite(pinUrl);
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);
  const rawStaffCookie = request.cookies.get(STAFF_SESSION_COOKIE_NAME)?.value;
  const staffSession = rawStaffCookie
    ? verifyStaffSessionCookie(rawStaffCookie)
    : null;
  const hasAuthenticatedCookie = Boolean(sessionCookie || staffSession);
  const device = parseDeviceMemory(request.cookies.get(DEVICE_COOKIE_NAME)?.value);
  const deviceHome = device?.use ? DOLPHIN_APPS[device.use].path : null;
  const app = appForPath(pathname);

  if (app && pathname === signInPathFor(DOLPHIN_APPS[app].path)) {
    return hasAuthenticatedCookie
      ? NextResponse.redirect(new URL(DOLPHIN_APPS[app].path, request.url))
      : signInScreen(request, DOLPHIN_APPS[app].path);
  }

  if (app || pathname.startsWith("/onboarding") || pathname.startsWith("/reloj")) {
    if (!hasAuthenticatedCookie) {
      const response = NextResponse.redirect(
        new URL(app ? signInPathFor(DOLPHIN_APPS[app].path) : "/login", request.url),
      );
      return rawStaffCookie ? clearPinCookies(response) : response;
    }

    if (pathname.startsWith("/onboarding") && !sessionCookie && staffSession) {
      return NextResponse.redirect(new URL("/app", request.url));
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-dolphin-pathname", pathname);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  if (AUTH_ROUTES.has(pathname) && searchParams.get("expired") === "1") {
    const response =
      deviceHome && pathname === "/login"
        ? NextResponse.redirect(new URL(signInPathFor(deviceHome), request.url))
        : NextResponse.next();
    response.cookies.delete("better-auth.session_token");
    response.cookies.delete("__Secure-better-auth.session_token");
    return clearPinCookies(response);
  }

  if (AUTH_ROUTES.has(pathname) && hasAuthenticatedCookie) {
    return NextResponse.redirect(new URL(deviceHome ?? "/app", request.url));
  }

  // Shared equipment always opens its own screen, even from the site's front page.
  if (pathname === "/" && deviceHome) {
    return NextResponse.redirect(new URL(deviceHome, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/app/:path*",
    "/onboarding/:path*",
    "/pos/:path*",
    "/cocina/:path*",
    "/meseros/:path*",
    "/reloj/:path*",
    "/login",
    "/registro",
  ],
};
