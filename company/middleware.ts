import { NextResponse, type NextRequest } from "next/server";

/**
 * An already signed-in person never sees the login form. A company user goes to their dashboard. A
 * builder goes there too, where they are told which account they are in and can switch: sending them
 * to the builder app instead left no way to reach the company sign-in.
 * A `?next=` return target is left to the login page, which validates it.
 */
export function middleware(request: NextRequest) {
  const role = request.cookies.get("btp_role")?.value;
  if ((role === "user" || role === "company") && !request.nextUrl.searchParams.has("next")) return NextResponse.redirect(new URL("/company/dashboard", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/login"] };
