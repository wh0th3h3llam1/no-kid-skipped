// Notifier: wakes the Grok Bot Notifier routine through its webhook trigger, and the Bot messages the parent's phone.
// Without a webhook the alert appears in the app only. Only program facts are sent, never family details.
export interface Alert { programId: string; program: string; status: string; pickup: string | null; message: string }
export async function notifyParent(a: Alert): Promise<{ channel: 'grok_bot' | 'app'; error: string | null }> {
  const url = process.env.GROK_BOT_WEBHOOK_URL, key = process.env.GROK_BOT_WEBHOOK_KEY;
  if (!url || !key) return { channel: 'app', error: null };
  if (!url.startsWith('https://')) return { channel: 'app', error: 'GROK_BOT_WEBHOOK_URL must start with https://' };
  try {
    const r = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(a) });
    return r.ok ? { channel: 'grok_bot', error: null } : { channel: 'app', error: `Grok Bot webhook returned HTTP ${r.status}` };
  } catch { return { channel: 'app', error: 'Grok Bot webhook could not be reached' }; }
}
