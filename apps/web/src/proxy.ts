import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { OPERATOR_COOKIE_NAME } from "./lib/operator-pin";
import {
  STAFF_SESSION_COOKIE_NAME,
  verifyStaffSessionCookie,
} from "./lib/staff-session";

const AUTH_ROUTES = new Set(["/login", "/registro"]);

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);
  const rawStaffCookie = request.cookies.get(STAFF_SESSION_COOKIE_NAME)?.value;
  const staffSession = rawStaffCookie
    ? verifyStaffSessionCookie(rawStaffCookie)
    : null;
  const hasAuthenticatedCookie = Boolean(sessionCookie || staffSession);

  if (
    pathname.startsWith("/app") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/pos") ||
    pathname.startsWith("/cocina") ||
    pathname.startsWith("/meseros") ||
    pathname.startsWith("/reloj")
  ) {
    if (!hasAuthenticatedCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      const response = NextResponse.redirect(loginUrl);
      if (rawStaffCookie && !staffSession) {
        response.cookies.delete(STAFF_SESSION_COOKIE_NAME);
        response.cookies.delete(OPERATOR_COOKIE_NAME);
      }
      return response;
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

  if (AUTH_ROUTES.has(pathname)) {
    if (searchParams.get("expired") === "1") {
      const response = NextResponse.next();
      response.cookies.delete("better-auth.session_token");
      response.cookies.delete("__Secure-better-auth.session_token");
      response.cookies.delete(STAFF_SESSION_COOKIE_NAME);
      response.cookies.delete(OPERATOR_COOKIE_NAME);
      return response;
    }

    if (hasAuthenticatedCookie) {
      return NextResponse.redirect(new URL("/app", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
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
