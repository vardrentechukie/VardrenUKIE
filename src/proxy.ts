import { NextResponse, type NextRequest } from "next/server";

/**
 * Tells server components which address was requested, so a signed-out visitor to a deep link returns to it after signing in.
 * It only forwards the path; authentication and authorisation stay in the server layouts and the API.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-vardren-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/company", "/company/:path*", "/officer", "/officer/:path*", "/admin", "/admin/:path*"] };
