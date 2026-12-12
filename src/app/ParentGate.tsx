import { useState, type ReactNode } from 'react';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import { Icon } from '../ui/Icon';

/** Family pages need the parent's passcode. Elves have their own tokens and never get this one. */
export function ParentGate({ children }: { children: ReactNode }) {
  const signedIn = useWorld((s) => s.signedIn);
  const [passcode, setPasscode] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (signedIn) return <>{children}</>;
  return (
    <main id="main" className="page gate">
      {signedIn === null ? <p>Opening the workshop.</p> : (
        <form className="plate gate-card" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError('');
          try { await api.signIn(passcode); location.reload(); } catch (x) { setError((x as Error).message); setBusy(false); }
        }}>
          <Icon name="lock" size={28} />
          <h1>Parents only</h1>
          <p>Your family's details and approvals are behind this passcode. The elves never get it.</p>
          <label htmlFor="passcode">Parent passcode</label>
          <input id="passcode" type="password" autoComplete="current-password" required autoFocus value={passcode} onChange={(e) => setPasscode(e.target.value)} aria-describedby={error ? 'gate-error' : undefined} />
          {error && <p id="gate-error" className="bad" role="alert">{error}</p>}
          <button className="btn btn-dark" disabled={busy}>{busy ? 'Checking' : 'Open the workshop'}</button>
        </form>
      )}
    </main>
  );
}
