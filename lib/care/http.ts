// Small HTTP helpers shared by the care API handlers.
export const respond = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

// Writes must come from this site's own pages.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const notFound = () => respond({ error: "Not found." }, 404);
export const forbidden = (error = "You don't have permission to do that.") => respond({ error }, 403);
export const badRequest = (error: string) => respond({ error }, 400);
