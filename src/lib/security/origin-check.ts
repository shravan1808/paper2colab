import { NextResponse } from "next/server";

/**
 * Verifies that browser POST requests carrying an Origin header match the request's host.
 * Returns a 403 NextResponse on cross-origin mismatch, or null if allowed.
 */
export function verifySameOrigin(request: Request): NextResponse | null {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return null;
  }

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return NextResponse.json(
      { error: "Cross-origin POST request rejected (invalid Origin)." },
      { status: 403 }
    );
  }

  if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
    return NextResponse.json(
      { error: "Cross-origin POST request rejected." },
      { status: 403 }
    );
  }

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const rawHost =
    forwardedHost ||
    request.headers.get("host")?.trim() ||
    new URL(request.url).host;

  if (!rawHost || originUrl.host.toLowerCase() !== rawHost.toLowerCase()) {
    return NextResponse.json(
      { error: "Cross-origin POST request rejected." },
      { status: 403 }
    );
  }

  return null;
}
