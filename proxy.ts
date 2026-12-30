import { NextResponse, type NextRequest } from "next/server";

const DRAFT_MODE_COOKIE = "__prerender_bypass";
const DRAFT_OFF_PARAM = "cms_draft";

function isPublicPagePath(pathname: string): boolean {
  if (pathname === "/next" || pathname.startsWith("/next/")) return false;
  if (pathname.startsWith("/admin") || pathname.startsWith("/api")) return false;
  if (pathname.startsWith("/_next")) return false;
  const last = pathname.split("/").pop() ?? "";
  return !last.includes(".");
}

export function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }
  if (!request.cookies.has(DRAFT_MODE_COOKIE)) return NextResponse.next();
  if (request.nextUrl.searchParams.get(DRAFT_OFF_PARAM) === "off") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (!isPublicPagePath(pathname)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = `/next/draft${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
