import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../state/api';
import { PublicHeader } from '../ui/Chrome';
import { Icon } from '../ui/Icon';

export function GiveThanks() {
  const [params] = useSearchParams();
  const sid = params.get('session_id');
  const [state, setState] = useState<'checking' | 'paid' | 'pending' | 'error'>(sid ? 'checking' : 'error');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!sid) { setMsg('No checkout session in the link.'); return; }
    api.confirmCheckout(sid).then((r) => setState(r.status === 'paid' ? 'paid' : 'pending')).catch((e) => { setState('error'); setMsg(String(e?.message ?? e)); });
  }, [sid]);
  return (
    <div className="public">
      <PublicHeader />
      <main id="main" className="page narrow">
        {state === 'checking' && <><h1>Checking your gift</h1><p>Confirming with Stripe.</p></>}
        {state === 'paid' && <><h1><Icon name="gift" size={36} /> Thank you.</h1><p className="lede">Your gift is on its way to the pickup site. The family sees “A donor gave this wish” and nothing about you.</p><p className="small mono">Stripe session {sid}</p><Link className="btn btn-dark" to="/give">See other wishes</Link></>}
        {state === 'pending' && <><h1>Payment not finished</h1><p>Stripe hasn't confirmed this payment yet. If you closed the page early, nothing was charged.</p><Link className="btn btn-ghost" to="/give">Back to wishes</Link></>}
        {state === 'error' && <><h1>We couldn't confirm that</h1><p>{msg}</p><Link className="btn btn-ghost" to="/give">Back to wishes</Link></>}
      </main>
    </div>
  );
}
