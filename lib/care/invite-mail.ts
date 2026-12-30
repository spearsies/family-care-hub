// Server-only invitation email. No account token, household name, role or care data leaves the app.
export type InviteMailConfig = { RESEND_API_KEY?: string; FCH_INVITE_FROM?: string; FCH_INVITE_ORIGIN?: string };
// Use trusted runtime configuration, never the request Host/Origin or a production fallback.
function signInUrl(config?: InviteMailConfig): string | null {
  try {
    const origin = config?.FCH_INVITE_ORIGIN || "";
    if (/[\s\x00-\x1f\x7f<>"'\\]/.test(origin)) return null;
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin + "/auth/sign-in";
  } catch { return null; }
}
export function mailConfigured(config?: InviteMailConfig) {
  return !!signInUrl(config) && !!config?.RESEND_API_KEY && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(config.FCH_INVITE_FROM || "");
}
export async function sendInviteMail(config: InviteMailConfig, email: string): Promise<boolean> {
  const destination = signInUrl(config);
  if (!destination || !mailConfigured(config)) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + config.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Family Care Hub <" + config.FCH_INVITE_FROM + ">",
        to: [email],
        subject: "You're invited to Family Care Hub",
        text: "You've been invited to a private Family Care Hub workspace. Open " + destination + " and request a sign-in code using this email address. If you weren't expecting this invitation, you can ignore it.",
        html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18332c"><h1 style="color:#28664f">Family Care Hub</h1><h2>You\'re invited</h2><p>You have been invited to a private family workspace.</p><p>Open the sign-in page and request a verification code using the email address that received this invitation.</p><p><a style="display:inline-block;background:#28664f;color:white;padding:14px 24px;border-radius:8px;text-decoration:none" href="' + destination + '">Open Family Care Hub</a></p><p style="color:#546b60">If you weren\'t expecting this invitation, you can ignore this message.</p></div>',
      }),
      signal: AbortSignal.timeout(8000),
    });
    // A provider acceptance is not proof of inbox delivery.
    return response.ok && typeof (await response.json() as {id?: unknown}).id === "string";
  } catch { return false; }
}
