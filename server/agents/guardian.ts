// Privacy Guardian: looks at who is asking and what they ask for, before any family detail is used.
// It can spot warning signs. It can't prove a charity is real, so the best result for an outside site is "known address" or "not verified".
import type { GuardResult, ProgramRecord } from '../../shared/types';

const TOO_MUCH: [RegExp, string][] = [
  [/social security|\bssn\b|\bitin\b|tax(payer)? id/i, 'a Social Security or tax number'],
  [/bank (account|details|info|statement|login)|routing number|account number|\biban\b/i, 'bank details'],
  [/(credit|debit) card|card number|\bcvv\b/i, 'a payment card'],
  [/\bpin\b(?! ?code)|(bank|email|account|current) password|one-time code|verification code/i, 'a password or security code'],
  [/immigration|visa status|citizenship|green card|\balien (registration )?number/i, 'immigration status'],
  [/(processing|application|registration|delivery|shipping) fee|gift ?card|wire transfer|pay (a|the) (fee|deposit)/i, 'money up front'],
];
/** "No Social Security number needed" is a good sign, not a request. */
const withoutNegatives = (t: string) => t.replace(/\b(no|not|never|without|don.t|doesn.t|won.t)\b[^.;,]{0,70}/gi, ' ');
export const excessive = (texts: (string | null | undefined)[]) => {
  const t = withoutNegatives(texts.filter(Boolean).join('. ').replace(/[_-]+/g, ' '));
  return TOO_MUCH.filter(([re]) => re.test(t)).map(([, label]) => label);
};

const KNOWN = ['toysfortots.org', 'salvationarmyusa.org', 'salvationarmy.org', '211.org', '211bayarea.org', 'unitedway.org', 'sfusd.edu', 'catholiccharitiesusa.org', 'ymca.org', 'bgca.org', 'redcross.org'];
const BRANDS = ['toysfortots', 'salvationarmy', 'angeltree', 'unitedway', 'redcross', 'catholiccharities', '1password'];
const SHORT = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'rebrand.ly', 'is.gd', 'cutt.ly'];
const under = (host: string, d: string) => host === d || host.endsWith(`.${d}`);

function address(url: string): { level: GuardResult['level']; reason: string } {
  let u: URL; try { u = new URL(url); } catch { return { level: 'unverified', reason: 'There is no working link to an official page.' }; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (u.protocol !== 'https:') return { level: 'blocked', reason: 'The page has no secure connection.' };
  if (u.username || u.password) return { level: 'blocked', reason: 'The link hides its real address.' };
  if (/^[\d.]+$/.test(host) || host.includes(':')) return { level: 'blocked', reason: 'The link is a bare number, not a named website.' };
  if (host.split('.').some((p) => p.startsWith('xn--'))) return { level: 'blocked', reason: 'The address uses look-alike letters.' };
  if (SHORT.some((d) => under(host, d))) return { level: 'blocked', reason: 'A shortened link hides where it goes.' };
  if (KNOWN.some((d) => under(host, d))) return { level: 'known', reason: `${host} is a charity address we recognize.` };
  if (/\.gov$/.test(host)) return { level: 'known', reason: `${host} is a government address.` };
  if (BRANDS.some((b) => host.replace(/[^a-z0-9]/g, '').includes(b))) return { level: 'blocked', reason: `${host} uses a known charity's name but is not its address.` };
  return { level: 'unverified', reason: `We could not verify who runs ${host}. Call them before you share anything.` };
}

export function reviewProgram(p: Pick<ProgramRecord, 'url' | 'required_docs' | 'apply_method' | 'reason_quote' | 'duplicate_rule' | 'demo'>): GuardResult {
  const asksTooMuch = excessive([...p.required_docs, p.apply_method, p.reason_quote, p.duplicate_rule]);
  const a = p.demo && p.url.startsWith('/portal/') ? { level: 'known' as const, reason: 'This is our own demo portal.' } : p.demo ? { level: 'unverified' as const, reason: 'A made-up program for the demo.' } : address(p.url);
  return { level: asksTooMuch.length ? 'blocked' : a.level, reasons: [...(asksTooMuch.length ? [`It asks for ${asksTooMuch.join(', ')}. A toy program doesn't need that.`] : []), a.reason], asksTooMuch };
}
