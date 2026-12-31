import type { CalendarScope } from "./projection";
import { validateScope } from "./projection";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TTL = 10 * 60 * 1000;
const encoder = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unbase64 = (value: string) => {
  if (!/^[a-zA-Z0-9_-]+$/.test(value)) throw new Error("Invalid encoding");
  return Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")), c=>c.charCodeAt(0));
};
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
export type OAuthConfig = { clientId: string; redirectUri: string };
export type PendingGrant = CalendarScope & { userId: string; state: string; verifier: string; redirectUri: string; expiresAt: number };
const required = (x: unknown): x is string => typeof x === "string" && x.length > 0;
function validateRedirect(value: string) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname))) ||
      url.pathname !== "/api/integrations/google-calendar/callback") throw new Error("Invalid calendar callback");
}

/** Prototype only. Caller must derive scope/user from a verified owner and persist state server-side. */
export async function prepareGrant(config: OAuthConfig, scope: CalendarScope, userId: string, now: number, forceConsent = false) {
  validateScope(scope);
  validateRedirect(config.redirectUri);
  if (!required(config.clientId) || !required(userId) || !Number.isFinite(now)) throw new Error("Invalid calendar connection");
  const state = random(), verifier = random();
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const pending: PendingGrant = {...scope,userId,state,verifier,redirectUri:config.redirectUri,expiresAt:now + TTL};
  const url = new URL(AUTH_ENDPOINT);
  url.search = new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:"code",
    scope:GOOGLE_CALENDAR_SCOPE,access_type:"offline",state,code_challenge:challenge,code_challenge_method:"S256",
    ...(forceConsent ? {prompt:"consent"} : {})}).toString();
  return { url: url.toString(), pending };
}

/** Check a pending grant before an atomic one-time consume; this helper alone does not stop replay. */
export function validateGrant(pending: PendingGrant, expected: CalendarScope & {userId:string; redirectUri:string; isOwner:boolean}, state: string, now: number) {
  validateScope(expected);
  if (!expected.isOwner || !Number.isFinite(now) || !Number.isFinite(pending.expiresAt) || now >= pending.expiresAt ||
      now < pending.expiresAt - TTL || !required(state) || pending.state !== state || pending.userId !== expected.userId ||
      pending.householdId !== expected.householdId || pending.connectionId !== expected.connectionId ||
      pending.redirectUri !== expected.redirectUri) throw new Error("Invalid or expired calendar authorization");
}

export type EncryptedToken = { keyVersion: string; iv: string; ciphertext: string };
function aad(scope: CalendarScope, keyVersion: string) {
  validateScope(scope);
  if (!required(keyVersion)) throw new Error("Invalid key version");
  return encoder.encode(JSON.stringify(["google-calendar",scope.householdId,scope.connectionId,keyVersion]));
}
async function importKey(key: Uint8Array<ArrayBuffer>) {
  if (key.byteLength !== 32) throw new Error("Invalid encryption key");
  return crypto.subtle.importKey("raw",key,"AES-GCM",false,["encrypt","decrypt"]);
}
export async function sealRefreshToken(key: Uint8Array<ArrayBuffer>, keyVersion: string, scope: CalendarScope, token: string): Promise<EncryptedToken> {
  if (!required(token) || token.length > 8192) throw new Error("Invalid refresh token");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(scope,keyVersion)},await importKey(key),encoder.encode(token));
  return {keyVersion,iv:b64url(iv),ciphertext:b64url(new Uint8Array(encrypted))};
}
export async function openRefreshToken(key: Uint8Array<ArrayBuffer>, keyVersion: string, scope: CalendarScope, record: EncryptedToken) {
  try {
    if (record.keyVersion !== keyVersion || record.ciphertext.length > 12000) throw new Error();
    const iv = unbase64(record.iv);
    if (iv.length !== 12) throw new Error();
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad(scope,keyVersion)},await importKey(key),unbase64(record.ciphertext));
    const value = new TextDecoder("utf-8",{fatal:true}).decode(plain);
    if (!required(value)) throw new Error();
    return value;
  } catch {
    throw new Error("Calendar credential decryption failed");
  }
}
