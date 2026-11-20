import { NextResponse, type NextRequest } from "next/server";
import { roleAppHref } from "@/lib/role-apps";

/**
 * Signed-in people skip the landing page and the sign-in gateway. The API sets the readable
 * `btp_role` hint cookie on sign-in and clears it on logout or when the session can't be restored.
 * It is only a hint: the dashboards still verify the real session.
 * (/signup is left to the signup wizard, which resumes unfinished onboarding.)
 */
export function middleware(request: NextRequest) {
  const role = request.cookies.get("btp_role")?.value;
  if (role === "user" || role === "company") return NextResponse.redirect(roleAppHref(role, "/dashboard"));
  return NextResponse.next();
}

export const config = { matcher: ["/", "/login"] };
