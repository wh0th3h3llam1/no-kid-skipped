// Four-step setup: household, kids, consent, 1Password checklist.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../state/api';
import { useWorld } from '../state/world';
import type { AgeBand, Household, Child } from '../../shared/types';
import { PublicHeader } from '../ui/Chrome';
import { Icon } from '../ui/Icon';
import { act } from './parts';

const BANDS: AgeBand[] = ['0-3', '4-6', '7-8', '9-11', '12-14', '15-17'];
const STEPS = ['Your household', 'Your kids', 'What the elves may know', 'Your 1Password vault'];

type KidDraft = Omit<Child, 'id'> & { id?: string };

export function Onboarding() {
  const s = useWorld((st) => st.snap);
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [h, setH] = useState<Household | null>(null);
  const [kids, setKids] = useState<KidDraft[]>([]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (s && !h) { setH(s.household); setKids(s.children.length ? s.children : [{ nickname: '', ageBand: '4-6', sizes: '', wishes: ['', '', ''], shareWithDonors: false }]); } }, [s, h]);
  if (!s || !h) return <div className="public"><PublicHeader /><main className="page narrow"><p>Loading your setup.</p></main></div>;

  const vault = s.proof.vault;
  const has = (re: RegExp) => vault.entries.some((e) => re.test(e.itemTitle) || re.test(e.category));
  const checks = [
    { label: 'A vault named Holiday Help, shared with a service account that can only read it', ok: vault.source === 'service_account' },
    { label: 'An Identity item: parent name, address, phone', ok: has(/identity/i) },
    { label: 'Document items: proof of address, proof of income, school letter', ok: has(/document|proof/i) },
    { label: 'A Secure Note called "My story", written once', ok: has(/story|secure ?note/i) },
    { label: 'Login items for each program portal, with a one-time code', ok: has(/login|portal/i) },
  ];

  const save = async () => {
    setBusy(true);
    const ok = await act('Saving', async () => {
      await api.saveHousehold({ ...h, ageBands: kids.map((k) => k.ageBand), consentAt: new Date().toISOString(), onboarded: true });
      for (const k of kids) {
        const clean = { ...k, wishes: k.wishes.filter(Boolean) };
        if (!clean.nickname) continue;
        if (k.id) await api.updateChild(k.id, clean); else await api.addChild(clean);
      }
    });
    setBusy(false);
    if (ok) { toast.success('Setup saved'); nav('/app'); }
  };

  const valid = [h.zip.match(/^\d{5}$/) !== null, kids.some((k) => k.nickname.trim()), agree, true][step];

  return (
    <div className="public">
      <PublicHeader />
      <main id="main" className="page onboard">
        <ol className="stepper" aria-label="Setup steps">{STEPS.map((t, i) => <li key={t} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>{t}</li>)}</ol>
        <form className="plate plate-form" onSubmit={(e) => { e.preventDefault(); if (!valid) return; if (step < 3) setStep(step + 1); else save(); }}>
          {step === 0 && (<>
            <h1>Your household</h1>
            <p>Only these facts ever reach the elves. No names, no documents.</p>
            <label>ZIP code<input inputMode="numeric" pattern="\d{5}" required value={h.zip} onChange={(e) => setH({ ...h, zip: e.target.value.trim() })} autoComplete="postal-code" /></label>
            <label>Household income<select value={h.incomeBracket} onChange={(e) => setH({ ...h, incomeBracket: e.target.value as Household['incomeBracket'] })}>
              <option value="under_25k">Under $25,000</option><option value="25_50k">$25,000 to $50,000</option><option value="50_75k">$50,000 to $75,000</option><option value="over_75k">Over $75,000</option><option value="prefer_not">Prefer not to say</option></select></label>
            <fieldset><legend>Getting to pickup</legend>{(['transit', 'car', 'walk'] as const).map((t) => <label key={t} className="radio"><input type="radio" name="transport" checked={h.transport === t} onChange={() => setH({ ...h, transport: t })} />{t === 'transit' ? 'Bus or train' : t === 'car' ? 'Car' : 'Walking'}</label>)}</fieldset>
            <fieldset><legend>Best pickup time</legend>{(['morning', 'afternoon', 'evening', 'any'] as const).map((t) => <label key={t} className="radio"><input type="radio" name="pickup" checked={h.pickupPref === t} onChange={() => setH({ ...h, pickupPref: t })} />{t[0].toUpperCase() + t.slice(1)}</label>)}</fieldset>
            <fieldset><legend>Language</legend>{(['en', 'es'] as const).map((t) => <label key={t} className="radio"><input type="radio" name="lang" checked={h.language === t} onChange={() => setH({ ...h, language: t })} />{t === 'en' ? 'English' : 'Español'}</label>)}</fieldset>
          </>)}
          {step === 1 && (<>
            <h1>Your kids</h1>
            <p>Use a nickname, not a legal name. Wishes stay private unless you share them with donors later.</p>
            {kids.map((k, i) => (
              <fieldset key={i} className="kid">
                <legend>Child {i + 1}</legend>
                <label>Nickname<input value={k.nickname} maxLength={30} onChange={(e) => setKids(kids.map((x, j) => j === i ? { ...x, nickname: e.target.value } : x))} /></label>
                <label>Age band<select value={k.ageBand} onChange={(e) => setKids(kids.map((x, j) => j === i ? { ...x, ageBand: e.target.value as AgeBand } : x))}>{BANDS.map((b) => <option key={b} value={b}>{b.replace('-', '–')}</option>)}</select></label>
                <label>Sizes (optional)<input value={k.sizes} maxLength={60} onChange={(e) => setKids(kids.map((x, j) => j === i ? { ...x, sizes: e.target.value } : x))} /></label>
                {[0, 1, 2].map((w) => <label key={w}>Wish {w + 1}<input value={k.wishes[w] ?? ''} maxLength={80} onChange={(e) => setKids(kids.map((x, j) => { if (j !== i) return x; const ws = [...x.wishes]; ws[w] = e.target.value; return { ...x, wishes: ws }; }))} /></label>)}
                {kids.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setKids(kids.filter((_, j) => j !== i))}><Icon name="trash" size={16} /> Remove</button>}
              </fieldset>
            ))}
            <button type="button" className="btn btn-ghost" onClick={() => setKids([...kids, { nickname: '', ageBand: '4-6', sizes: '', wishes: ['', '', ''], shareWithDonors: false }])}><Icon name="plus" size={16} /> Add a child</button>
          </>)}
          {step === 2 && (<>
            <h1>What the elves may know</h1>
            <div className="two-col">
              <div><h3 className="h-sm">They may remember</h3><ul className="plain"><li>ZIP code</li><li>Kids' age bands</li><li>Income bracket</li><li>Transport and pickup time</li><li>Which programs you applied to</li></ul></div>
              <div><h3 className="h-sm">They never hold</h3><ul className="plain struck"><li>Names and birthdates</li><li>Documents and ID numbers</li><li>Income proof</li><li>Your story</li><li>Passwords and codes</li></ul></div>
            </div>
            <p>Every sign-in and every submission waits for your approval on your phone. You can export or delete everything from Privacy.</p>
            <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I agree the elves may use the facts on the left.</label>
          </>)}
          {step === 3 && (<>
            <h1>Your 1Password vault</h1>
            <p>Create these in 1Password. This page ticks them off by reading item names and field labels only. It never reads a value.</p>
            <ul className="checklist">{checks.map((c) => <li key={c.label} className={c.ok ? 'ok' : ''}><Icon name={c.ok ? 'check' : 'clock'} size={16} /> {c.label}</li>)}</ul>
            {vault.source !== 'service_account' && <p className="small bad">Not connected yet{vault.error ? `: ${vault.error}` : ''}. Ask your helper to add the read-only service account token to the app's 1Password Environment. You can finish setup now and come back.</p>}
            <p className="small">Also in 1Password: run Watchtower on new portal accounts, use Masked Email for each program, and add a trusted helper to the Holiday Help vault.</p>
          </>)}
          <div className="row form-actions">
            {step > 0 && <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>Back</button>}
            <button className="btn btn-dark" disabled={!valid || busy}>{step < 3 ? 'Continue' : busy ? 'Saving' : 'Open my workshop'}</button>
          </div>
        </form>
      </main>
    </div>
  );
}
