// Owner: agent D. Stripe Checkout (hosted page). Test mode when STRIPE_SECRET_KEY starts with sk_test_.
// Elves never buy; card data never touches our server. Never throws: the unconfigured path returns an error string.
import Stripe from 'stripe';
import type { Gift } from '../../shared/types';

export type StripeMode = 'test' | 'live' | 'unconfigured';
export function stripeMode(): StripeMode { const k = process.env.STRIPE_SECRET_KEY || ''; return k.startsWith('sk_test_') ? 'test' : k.startsWith('sk_live_') ? 'live' : 'unconfigured'; }

let client: Stripe | null = null;
function stripe(): Stripe | null {
  if (stripeMode() === 'unconfigured') return null;
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY as string, { timeout: 20_000, maxNetworkRetries: 1, appInfo: { name: 'No Kid Skipped' } });
  return client;
}
const clean = (e: unknown) => String((e as Error)?.message || e).replace(/sk_(test|live)_[A-Za-z0-9]+/g, 'sk_***').slice(0, 200);

export async function createCheckout(a: { gift: Gift; orderId: string; wishId: string | null; buyer: 'donor' | 'parent'; origin: string }): Promise<{ url: string | null; sessionId: string | null; mode: StripeMode; error: string | null }> {
  const s = stripe();
  if (!s) return { url: null, sessionId: null, mode: 'unconfigured', error: 'STRIPE_SECRET_KEY not set (add Stripe test keys to the 1Password Environment)' };
  try {
    const session = await s.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: a.gift.priceCents,
          product_data: { name: a.gift.name, description: `${a.gift.blurb} Ships to the program's pickup site, never a family address.`.slice(0, 500) },
        },
      }],
      success_url: `${a.origin}/give/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${a.origin}/give`,
      metadata: { orderId: a.orderId, wishId: a.wishId ?? '', buyer: a.buyer, giftId: a.gift.id },
      payment_intent_data: { metadata: { orderId: a.orderId } },
      submit_type: a.buyer === 'donor' ? 'donate' : 'pay',
    });
    return { url: session.url, sessionId: session.id, mode: stripeMode(), error: null };
  } catch (e) {
    return { url: null, sessionId: null, mode: stripeMode(), error: `Stripe error: ${clean(e)}` };
  }
}

/** Verify signature with STRIPE_WEBHOOK_SECRET; returns paid orderId if checkout.session.completed. */
export async function handleWebhook(rawBody: string, signature: string | null): Promise<{ paidOrderId: string | null; sessionId: string | null }> {
  const s = stripe(); const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!s || !secret || !signature) return { paidOrderId: null, sessionId: null };
  try {
    const event = s.webhooks.constructEvent(rawBody, signature, secret);
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === 'paid' || session.payment_status === 'no_payment_required') return { paidOrderId: session.metadata?.orderId || null, sessionId: session.id };
      return { paidOrderId: null, sessionId: session.id };
    }
  } catch (e) {
    console.warn(`[stripe] webhook rejected: ${clean(e)}`);
  }
  return { paidOrderId: null, sessionId: null };
}

/** Used by the success page when webhooks can't reach localhost. */
export async function confirmSession(sessionId: string): Promise<{ paid: boolean; orderId: string | null }> {
  const s = stripe();
  if (!s || !/^cs_(test|live)_/.test(sessionId)) return { paid: false, orderId: null };
  try {
    const session = await s.checkout.sessions.retrieve(sessionId);
    return { paid: session.payment_status === 'paid' || session.payment_status === 'no_payment_required', orderId: session.metadata?.orderId || null };
  } catch (e) {
    console.warn(`[stripe] confirm failed: ${clean(e)}`);
    return { paid: false, orderId: null };
  }
}
