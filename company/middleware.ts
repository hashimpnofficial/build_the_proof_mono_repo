import { NextResponse, type NextRequest } from "next/server";
import { roleAppHref } from "@/lib/role-apps";

/**
 * An already signed-in person never sees the login form: send them to their own dashboard.
 * A `?next=` return target is left to the login page, which validates it.
 */
export function middleware(request: NextRequest) {
  const role = request.cookies.get("btp_role")?.value;
  if (role === "user") return NextResponse.redirect(roleAppHref("user", "/dashboard"));
  if (role === "company" && !request.nextUrl.searchParams.has("next")) return NextResponse.redirect(new URL("/company/dashboard", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/login"] };
