import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { isDeadSessionError } from "@/lib/authErrors";

// Signed-in users are sent to the dashboard from these (marketing + sign-in).
// /try is workout 1 before sign-up (B-20); an athlete with an account trains in the app.
const AUTH_PAGES = ["/", "/login", "/try"];
// Reachable without a session, and never bounced for a signed-in user: the pilot
// application page, legal pages, and the email-link callback (a signed-in user
// opening a password reset or confirmation link must still be able to finish it),
// the read-only viewer page a parent or coach opens from an athlete's link (P-06),
// and the public recruiting resume an athlete publishes (P-07).
const ALWAYS_PUBLIC = ["/pilot", "/join", "/privacy", "/terms", "/auth/callback", "/unsubscribe", "/view", "/resume"];

function clearSupabaseCookies(request: NextRequest, response: NextResponse) {
  request.cookies
    .getAll()
    .filter(({ name }) => name.startsWith("sb-"))
    .forEach(({ name }) => response.cookies.set(name, "", { path: "/", maxAge: 0 }));
}

function redirectTo(
  request: NextRequest,
  pathname: string,
  from: NextResponse,
  { clearSession = false }: { clearSession?: boolean } = {}
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const redirect = NextResponse.redirect(url);

  // Carry over any cookies the Supabase client refreshed during this request.
  // Dropping them would strand the rotated refresh token and cause
  // "Invalid Refresh Token: Already Used" on the very next request.
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));

  if (clearSession) clearSupabaseCookies(request, redirect);
  return redirect;
}

// The public sales demo runs entirely on static sample data. It skips the
// auth check (and its Supabase call) so it works logged out, and stays
// viewable for a signed-in coach who wants to show it to someone else.
const DEMO_PATH = "/demo";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === DEMO_PATH) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        }
      }
    }
  );

  let user: User | null = null;
  let deadSession = false;

  try {
    const { data, error } = await supabase.auth.getUser();
    user = data.user;
    deadSession = isDeadSessionError(error);
  } catch (error) {
    // A transient failure talking to Supabase must not crash every page;
    // treat it as signed out but leave the cookies alone so the session
    // recovers on the next request.
    console.error("Session check failed in proxy", error);
  }

  const pathname = request.nextUrl.pathname;
  const isAuthPage = AUTH_PAGES.includes(pathname);
  // Invite links open signed out too: the page saves the code and walks a new
  // athlete through sign-up (see src/app/join/[code]).
  const isInviteLink = pathname.startsWith("/join/");
  const isPublic = isAuthPage || ALWAYS_PUBLIC.includes(pathname) || isInviteLink;

  if (!user && !isPublic) {
    return redirectTo(request, "/login", response, { clearSession: deadSession });
  }

  if (user && isAuthPage) {
    return redirectTo(request, "/dashboard", response);
  }

  // Signed out on a public page with a dead session: drop the stale cookies so
  // the browser stops retrying a refresh token that can never work again.
  if (!user && deadSession) {
    clearSupabaseCookies(request, response);
  }

  return response;
}

// PWA files must be reachable without a session (and without the signed-in redirect):
// the browser fetches the manifest and sw.js unauthenticated, and the service worker
// precaches the static /offline page. None of them contain user data.
export const config = {
  // Skip Next internals and static/metadata/PWA files (robots.txt, sitemap.xml,
  // manifest, service worker, icons, images), generated metadata routes
  // (icon, apple-icon, opengraph-image, twitter-image; Next appends a hash to
  // their URLs, hence the optional suffix), the public /api/pilot and /api/waitlist endpoints, the
  // /api/daily-summary, /api/checkin-reminders and /api/push-reminders cron endpoints (they check
  // their own CRON_SECRET), the one-click /api/reminders/unsubscribe, the Stripe /api/billing/webhook
  // (it checks Stripe's signature), /api/billing/parent-checkout (it checks the parent's link), and the
  // static /offline page. Without this they were redirected to /login for
  // signed-out visitors.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|sw\\.js$|icons/|offline$|(?:icon|apple-icon|opengraph-image|twitter-image)(?:-[a-z0-9]+)?$|api/pilot$|api/waitlist$|api/daily-summary$|api/checkin-reminders$|api/push-reminders$|api/reminders/unsubscribe$|api/billing/webhook$|api/billing/parent-checkout$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest|js|map)$).*)"
  ]
};
