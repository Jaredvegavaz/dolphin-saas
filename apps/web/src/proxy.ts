import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const AUTH_ROUTES = new Set(["/login", "/registro"]);

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);

  if (
    pathname.startsWith("/app") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/pos") ||
    pathname.startsWith("/cocina") ||
    pathname.startsWith("/meseros") ||
    pathname.startsWith("/reloj")
  ) {
    if (!sessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (AUTH_ROUTES.has(pathname)) {
    if (searchParams.get("expired") === "1") {
      const response = NextResponse.next();
      response.cookies.delete("better-auth.session_token");
      response.cookies.delete("__Secure-better-auth.session_token");
      return response;
    }

    if (sessionCookie) {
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
