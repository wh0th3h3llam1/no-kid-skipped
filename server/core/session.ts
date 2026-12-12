// Parent sign-in: one passcode (PARENT_PASSCODE, from 1Password or .env.local) and a signed, httpOnly cookie.
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from './flows';

if (!process.env.PARENT_PASSCODE) { process.env.PARENT_PASSCODE = randomBytes(24).toString('base64url'); console.warn('[env] PARENT_PASSCODE is not set, so nobody can sign in. Run `npm run secrets:init`.'); }
const HOURS = 12;
// the passcode is part of the key, so changing it signs everyone out
const sign = (exp: string) => createHmac('sha256', `${process.env.SESSION_SECRET}:${process.env.PARENT_PASSCODE}`).update(`parent:${exp}`).digest('base64url');
export function signedIn(c: Context) {
  const [exp, mac] = (getCookie(c, 'nks_parent') ?? '').split('.');
  return Boolean(exp && mac && safeEqual(mac, sign(exp)) && Number(exp) > Date.now());
}
let fails: number[] = []; // shortcut: one shared limit, enough for a single household
export function signIn(c: Context, passcode: string): 'ok' | 'no' | 'wait' {
  fails = fails.filter((t) => Date.now() - t < 60_000); if (fails.length >= 10) return 'wait';
  if (!safeEqual(passcode, process.env.PARENT_PASSCODE!)) { fails.push(Date.now()); return 'no'; }
  const exp = String(Date.now() + HOURS * 36e5);
  setCookie(c, 'nks_parent', `${exp}.${sign(exp)}`, { httpOnly: true, sameSite: 'Strict', secure: c.req.header('x-forwarded-proto') === 'https', path: '/', maxAge: HOURS * 3600 });
  return 'ok';
}
export const signOut = (c: Context) => deleteCookie(c, 'nks_parent', { path: '/' });
