// Form Elf: opens the demo portal in a visible browser, signs in, fills every field and STOPS.
// Submitting is a separate function that only runs after the parent's approval, and the portal checks that approval again itself.
// It can only open this app's own demo portal, so family details never go to another site.
import type { Browser, Page } from 'playwright';
import { excessive } from './guardian';
import { familyDetails, portalLogin, type Source } from '../onepassword/family';

const base = () => `http://localhost:${process.env.PORT || 8787}`;
let browser: Browser | null = null;
const pages = new Map<string, Page>(); const shots = new Map<string, Buffer>(); // memory only
export const previewOf = (programId: string) => shots.get(programId) ?? null;
export async function closeForm(programId: string) { shots.delete(programId); const p = pages.get(programId); pages.delete(programId); await p?.context().close().catch(() => {}); if (!pages.size) { await browser?.close().catch(() => {}); browser = null; } }

async function open(): Promise<Page> {
  if (!browser?.isConnected()) {
    const { chromium } = await import('playwright');
    const opts = { headless: process.env.FILLER_HEADLESS === '1', slowMo: process.env.FILLER_HEADLESS === '1' ? 0 : 250 };
    browser = await chromium.launch({ ...opts, channel: process.env.FILLER_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chrome') }).catch(() => chromium.launch(opts));
  }
  const p = await (await browser.newContext({ viewport: { width: 760, height: 900 } })).newPage(); p.setDefaultTimeout(15_000); return p;
}

export async function fillForm(programId: string, facts: { zip: string; householdSize: number; ageBands: string[] }): Promise<{ fields: string[]; source: Source }> {
  await closeForm(programId);
  const login = await portalLogin();
  const p = await open(); pages.set(programId, p);
  try {
    await p.goto(`${base()}/portal/login`);
    await p.fill('#username', login.username); await p.fill('#password', login.password); await p.click('button[type=submit]');
    if (!p.url().includes('/portal/otp')) throw new Error('The portal refused the saved login');
    for (let attempt = 0; attempt < 2 && p.url().includes('/portal/otp'); attempt++) { await p.fill('#code', await login.otp()); await p.click('button[type=submit]'); }
    if (p.url().includes('/portal/otp')) throw new Error('The portal refused the one-time code');
    await p.goto(`${base()}/portal/apply?program=${encodeURIComponent(programId)}`);
    // Privacy Guardian reads the live form before any family detail leaves 1Password.
    const tooMuch = excessive(await p.locator('#application-form label, #application-form legend').allTextContents());
    if (tooMuch.length) throw new Error(`Privacy Guardian stopped this form. It asks for ${tooMuch.join(', ')}`);
    const { details, source } = await familyDetails();
    const plan: [string, string, string][] = [
      ['ZIP code', '#zip', facts.zip], ['Household size', '#hh', String(facts.householdSize)], ['Children’s age bands', '#ages', facts.ageBands.join(', ')],
      ['Parent full name', '#name', details.name], ['Home address', '#addr', details.address], ['Phone', '#tel', details.phone], ['Explain your need', '#need', details.need],
    ];
    for (const [, sel, value] of plan) await p.fill(sel, value);
    shots.set(programId, await p.screenshot({ fullPage: true }));
    return { fields: plan.map(([label]) => label), source };
  } catch (e) { await closeForm(programId); throw e; }
}

/** Presses Submit on the filled form. False when the browser window is gone and the form must be filled again first. */
export async function pressSubmit(programId: string): Promise<boolean> {
  const p = pages.get(programId);
  if (!p || p.isClosed() || !(await p.locator('#application-form').count().catch(() => 0))) return false;
  await p.click('#application-form button[type=submit]'); await p.waitForURL(/\/portal\/status/);
  await closeForm(programId);
  return true;
}
