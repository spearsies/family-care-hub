// Small HTTP helpers shared by the care API handlers.
export const respond = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

// Writes must come from this site's own pages.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

const MAX_BODY = 100_000;
// Accept only JSON bodies of a sane size. Requiring application/json also means a
// cross-site HTML form can't post here without a CORS preflight.
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return null;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return null;
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const notFound = () => respond({ error: "Not found." }, 404);
export const forbidden = (error = "You don't have permission to do that.") => respond({ error }, 403);
export const badRequest = (error: string) => respond({ error }, 400);
