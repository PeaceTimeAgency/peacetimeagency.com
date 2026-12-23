
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "pta_creator_session";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const namespace =
    process.env.PTA_ANALYTICS_NAMESPACE;

  const isPortalsLocked =
    process.env.HIDE_ADMIN_PORTAL === "true";

  const lockedPaths = [
    "/admin",
    "/creator-portal",
    "/creator",
    "/staff",
    "/creators",
    "/apply",
    "/cardform",
  ];

  const isTargetingPortal = lockedPaths.some(
    (path) =>
      pathname === path ||
      pathname.startsWith(`${path}/`)
  );

  if (isPortalsLocked && isTargetingPortal) {
    const url = request.nextUrl.clone();

    url.pathname = "/";
    url.search = "";

    return NextResponse.redirect(url);
  }

  // Preserve existing legacy creator protection.
  if (
    pathname === "/creator-portal" ||
    pathname.startsWith("/creator-portal/")
  ) {
    const session = request.cookies.get(
      SESSION_COOKIE_NAME
    );

    if (!session) {
      const url = request.nextUrl.clone();

      url.pathname = "/creators";
      url.search = "";

      return NextResponse.redirect(url);
    }
  }

  // Protect admin subpages using current cookies.
  if (pathname.startsWith("/admin/")) {
    const validNamespace =
      namespace === "development" ||
      namespace === "production";

    const session = validNamespace
      ? request.cookies.get(
          `pta_admin_session_${namespace}`
        )?.value
      : undefined;

    if (
      !session ||
      !/^[a-f0-9]{64}$/.test(session)
    ) {
      const url = request.nextUrl.clone();

      url.pathname = "/admin";
      url.search = "";

      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/creator-portal/:path*",
    "/creator/:path*",
    "/staff/:path*",
    "/admin/:path*",
    "/creators/:path*",
    "/apply/:path*",
    "/cardform/:path*",
  ],
};
