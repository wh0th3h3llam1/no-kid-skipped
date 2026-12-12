// Donor board: anonymized wishes and gifts that ship to the pickup site.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import type { Gift, PublicWish } from '../../shared/types';
import { PublicHeader } from '../ui/Chrome';
import { GiftScene } from '../ui/SceneSlot';
import { money } from '../ui/format';
import { Icon } from '../ui/Icon';

export function Give() {
  const [wishes, setWishes] = useState<PublicWish[] | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const liveWishes = useWorld((s) => s.snap?.wishes);

  useEffect(() => {
    Promise.all([api.publicWishes(), api.gifts()]).then(([w, g]) => { setWishes(w); setGifts(g); }).catch((e) => setError(String(e?.message ?? e)));
  }, [liveWishes?.map((w) => w.status).join()]);

  const give = async (gift: Gift, wish: PublicWish | null) => {
    setBusy(wish?.id ?? gift.id);
    try {
      const r = await api.checkout({ giftId: gift.id, wishId: wish?.id ?? null, buyer: 'donor' });
      if (r.url) window.location.assign(r.url);
      else toast('Payments are not switched on yet', { description: `Your order ${r.orderId} was saved. Stripe ${r.mode === 'unconfigured' ? 'keys are not configured on this server' : 'did not return a checkout page'}.` });
    } catch (e) { toast.error('Checkout failed', { description: e instanceof Error ? e.message : String(e) }); }
    setBusy(null);
  };

  const giftFor = (w: PublicWish) => gifts.find((g) => g.id === w.giftId) ?? null;
  const visible = (wishes ?? []).filter((w) => w.status === 'live' || w.status === 'adopted' || w.status === 'fulfilled');

  return (
    <div className="public">
      <PublicHeader />
      <main id="main" className="give">
        <section className="give-hero">
          <div className="give-copy">
            <h1>Give a gift, not an address.</h1>
            <p className="lede">Every wish here is anonymized. Your gift ships to the program's pickup site, never to a family.</p>
          </div>
          <div className="give-scene"><GiftScene wishCount={visible.length || 6} adoptedIds={visible.filter((w) => w.status !== 'live').map((w) => w.id)} /></div>
        </section>
        {error && <p className="error" role="alert">Couldn't load wishes: {error}</p>}
        {!wishes && !error && <p className="muted center">Loading wishes.</p>}
        {wishes && visible.length === 0 && <p className="empty center">No wishes are live right now. Parents share them from their workshop, and a person reviews each one first.</p>}
        <ul className="wish-grid">
          {visible.map((w) => {
            const g = giftFor(w);
            return (
              <li key={w.id} className={`wish wish-${w.status}`}>
                <p className="wish-who">A child, {w.ageBand.replace('-', '–')}, {w.area}</p>
                <p className="wish-text">“{w.wish}”</p>
                {g && <p className="small">{g.name}, {money(g.priceCents)}</p>}
                <p className="small muted">{w.anonymizedBy === 'xai' ? 'Personal details removed by xAI, then reviewed by a person.' : 'Personal details removed by rules, then reviewed by a person.'}</p>
                {w.status === 'live' && g ? <button className="btn btn-dark" disabled={busy === w.id} onClick={() => give(g, w)}>{busy === w.id ? 'Opening checkout' : `Give this gift, ${money(g.priceCents)}`}</button>
                  : <p className="ok"><Icon name="check" size={16} /> {w.status === 'fulfilled' ? 'Delivered to the pickup site' : 'Already given'}</p>}
              </li>
            );
          })}
        </ul>
        {gifts.length > 0 && (
          <section className="gift-shelf">
            <h2>Or fill the pickup site's shelf</h2>
            <ul className="shelf">{gifts.map((g) => <li key={g.id}><strong>{g.name}</strong><span className="small">{g.blurb}</span><button className="btn btn-sm" disabled={busy === g.id} onClick={() => give(g, null)}>{money(g.priceCents)}</button></li>)}</ul>
          </section>
        )}
        <p className="small center muted">Payments by Stripe Checkout. Card details never reach this site. Demo data.</p>
      </main>
    </div>
  );
}
