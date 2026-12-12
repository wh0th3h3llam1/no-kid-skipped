// Owner: agent D. Email through Resend when RESEND_API_KEY and NOTIFY_TO are set; otherwise logs (channel 'log').
// NOTIFY_FROM defaults to Resend's shared test sender, which only delivers to the Resend account owner's address.
import { Resend } from 'resend';

let resend: Resend | null = null;

export async function notifyParent(m: { subject: string; text: string }): Promise<{ channel: 'email' | 'log'; id: string | null; error: string | null }> {
  const key = process.env.RESEND_API_KEY; const to = process.env.NOTIFY_TO;
  if (!key || !to) { console.log(`[notify] ${m.subject}: ${m.text}`); return { channel: 'log', id: null, error: null }; }
  try {
    if (!resend) resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: process.env.NOTIFY_FROM || 'No Kid Skipped <onboarding@resend.dev>',
      to: [to],
      subject: m.subject.slice(0, 120),
      text: `${m.text}\n\nNo Kid Skipped. Your elves never see your passwords or documents.`,
    });
    if (error) { console.log(`[notify] email failed, logged instead. ${m.subject}: ${m.text}`); return { channel: 'log', id: null, error: `Resend: ${error.message}`.slice(0, 200) }; }
    return { channel: 'email', id: data?.id ?? null, error: null };
  } catch (e) {
    console.log(`[notify] email failed, logged instead. ${m.subject}: ${m.text}`);
    return { channel: 'log', id: null, error: String((e as Error)?.message || e).replace(/re_[A-Za-z0-9_]+/g, 're_***').slice(0, 200) };
  }
}
