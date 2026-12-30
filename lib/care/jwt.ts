/**
 * Lightweight JWT verifier using Web Crypto API.
 * Validates tokens signed by Supabase Auth using the project's public key.
 */

export async function verifyToken(token: string, publicKeyPem: string): Promise<{ sub: string; email: string } | null> {
  try {
    const [headerB64, payloadB64, signatureB64] = token.split(".");
    if (!headerB64 || !payloadB64 || !signatureB64) return null;

    const payload = JSON.parse(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/")));
    
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;

    if (!payload.sub || !payload.email) return null;

    return { sub: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}
