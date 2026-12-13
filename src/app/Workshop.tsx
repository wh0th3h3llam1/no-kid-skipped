// The parent's home: the 3D snow globe behind a scroll story of live plates.
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { WorkshopScene } from '../ui/SceneSlot';
import { ElfFeed, ElfRail } from '../ui/Elves';
import { Icon } from '../ui/Icon';
import { useStepTriggers } from '../ui/smooth';
import { day, programName, time } from '../ui/format';
import { act, ApprovalCard, AppStatusLine, FillStatus, PickupCard, ProgramList, SimTag, Timeline, Verdict, YourTurn } from './parts';

const findPrograms = () => api.runScout().then((r) => toast(r.message));

export function Workshop() {
  const s = useWorld((st) => st.snap);
  const setFocus = useWorld((st) => st.setFocus);
  useStepTriggers([Boolean(s)]);

  if (!s) return (<><WorkshopScene mode="app" /><main id="main" className="story"><section className="stop"><div className="plate"><p>Opening the workshop.</p></div></section></main></>);

  const pending = s.approvals.filter((a) => a.status === 'pending');
  const yourTurn = s.applications.filter((a) => a.status === 'your_turn');
  const scouting = s.elves.scout?.state === 'searching';
  const missing = s.documents.filter((d) => !d.itemTitle);
  const bay = s.programs.find((p) => p.id === 'bayview') ?? s.programs.find((p) => s.verdicts[p.id]?.verdict === 'eligible');
  const eligibleNoApp = s.programs.filter((p) => s.verdicts[p.id]?.verdict === 'eligible' && p.status === 'open' && p.guard?.level !== 'blocked' && !s.applications.some((a) => a.programId === p.id));
  const fu = s.elves.followup;
  const checked = s.programs.filter((p) => s.checks[p.id]);

  return (
    <>
      <WorkshopScene mode="app" />
      <ElfRail />
      <aside className="feed-dock" aria-label="Elf group chat" data-lenis-prevent><p className="rail-title">Group chat</p><ElfFeed /></aside>
      <main id="main" className="story">
        <section className="stop stop-hero" data-step="hero">
          <div className="plate plate-hero">
            <h1>Your workshop is running.</h1>
            <p className="lede">{s.summary?.text ?? 'Five elves find toy programs, fill the forms and watch for results. Only you can send one.'}</p>
            {s.summary && <p className="small">{s.summary.source === 'xai' ? `Written by xAI${s.summary.requestId ? `, request ${s.summary.requestId}` : ''}` : 'Rules-only summary (xAI not configured)'}{s.summary.at ? `, ${time(s.summary.at)}` : ''}</p>}
            <div className="row">
              <button className="btn btn-red" disabled={scouting} onClick={() => act('The search', findPrograms)}>{scouting ? 'Scout is searching' : 'Find programs'}</button>
              <button className="btn btn-ghost" onClick={() => act('Summary', () => api.refreshSummary())}>Today's summary</button>
              {!s.household.onboarded && <Link className="btn btn-ghost" to="/start">Finish setup</Link>}
            </div>
          </div>
        </section>

        <section className="stop" data-step="find" id="find">
          <div className="plate">
            <h2>{s.programs.length ? `Scout found ${s.programs.length} program${s.programs.length === 1 ? '' : 's'}` : 'Scout is looking'}</h2>
            <p>Read from official pages. Every rule comes with its quote. Pick one to see its house.</p>
            <ProgramList s={s} />
          </div>
        </section>

        <section className="stop" data-step="check" id="check">
          <div className="plate">
            <h2>No quote, no stamp</h2>
            <p>The xAI API checks every record before you see it: fields present, every rule backed by the page's own words.</p>
            {checked.length ? (
              <ul className="check-list">
                {checked.map((p) => { const c = s.checks[p.id]; return (
                  <li key={p.id} className={c.ok ? 'ok' : 'bad'}>
                    <Icon name={c.ok ? 'check' : 'alert'} size={18} />
                    <div><strong>{p.name}</strong><p className="small">{c.note}</p>
                      <p className="small mono">{c.source === 'xai' ? `xAI ${c.model ?? ''} request ${c.requestId ?? 'pending'}${c.cached ? ' (cached)' : ''}` : 'rules only, xAI not configured'}</p></div>
                  </li>); })}
              </ul>
            ) : <p className="empty">Nothing to check yet.</p>}
          </div>
        </section>

        <section className="stop" data-step="match" id="match">
          <div className="plate">
            <h2>Sorted by your family's facts</h2>
            <p>Match Elf compares ZIP, age bands, income bracket and transport with each rule. It never stretches eligibility.</p>
            {Object.keys(s.verdicts).length ? (
              <ul className="verdicts">
                {s.programs.filter((p) => s.verdicts[p.id]).map((p) => { const v = s.verdicts[p.id]; return (
                  <li key={p.id}><button className="linklike" onClick={() => setFocus({ kind: 'program', id: p.id })}><strong>{p.name}</strong></button> <Verdict s={s} id={p.id} /><SimTag on={v.simulated} />
                    <p className="small">{v.reason}</p>{v.quote && <blockquote className="quote quote-sm">“{v.quote}”</blockquote>}</li>); })}
              </ul>
            ) : <p className="empty">Match Elf sorts programs once Scout's records are checked.</p>}
          </div>
        </section>

        <section className="stop" data-step="disclose" id="disclose">
          <div className="plate">
            <h2>Grok sees the basics, not your family</h2>
            <div className="two-col">
              <div><h3 className="h-sm"><Icon name="upload" size={16} /> Shared with Grok</h3>
                <ul className="plain"><li>ZIP {s.household.zip}</li><li>Income range and language</li><li>Travel by {s.household.transport}</li><li>{s.household.ageBands.map((b) => `ages ${b.replace('-', '–')}`).join(' and ')}</li></ul></div>
              <div><h3 className="h-sm"><Icon name="lock" size={16} /> Stays in 1Password</h3>
                <ul className="plain struck"><li>Name, address and phone</li><li>Documents and ID numbers</li><li>Your family story</li></ul></div>
            </div>
            {s.programs.length > 0 && <p className="bring"><Icon name="lock" size={16} /> Privacy Guardian checked {s.programs.length} program{s.programs.length === 1 ? '' : 's'}. {s.programs.filter((p) => p.guard?.level === 'blocked').length || 'None'} stopped for asking too much or looking unsafe.</p>}
            {s.documents.length > 0 && <p className="bring"><Icon name="doc" size={16} /> {missing.length ? `Still needed: ${missing.map((d) => d.requirement).join(', ')}.` : 'Every document is matched.'} <Link to="/app/documents">See documents</Link></p>}
            <button className="linklike" onClick={() => setFocus({ kind: 'drawer' })}>See the locked drawer</button>
          </div>
        </section>

        <section className="stop" data-step="approve" id="approve">
          <div className="plate plate-wide">
            <h2>It fills the form. You send it.</h2>
            <p>Form Elf signs in with 1Password, fills every box and stops. The program can't receive anything until you approve it here.</p>
            {eligibleNoApp.map((p) => <div key={p.id} className="row"><span>{p.name} is eligible and open.</span><button className="btn btn-dark btn-sm" onClick={() => act('Starting', () => api.startApplication(p.id)).then((ok) => ok && toast('Form Elf is on it'))}>Fill in the form</button></div>)}
            {pending.length === 0 && yourTurn.length === 0 && !eligibleNoApp.length && !s.applications.some((a) => a.status === 'draft' || a.status === 'signed_in') && <p className="empty">No approvals waiting.</p>}
            {s.applications.map((a) => <FillStatus key={a.id} app={a} s={s} />)}
            {pending.map((a) => <ApprovalCard key={a.id} a={a} s={s} />)}
            {yourTurn.map((a) => <YourTurn key={a.id} app={a} s={s} />)}
          </div>
        </section>

        <section className="stop" data-step="watch" id="watch">
          <div className="plate">
            <h2>Notifier speaks up when it matters</h2>
            <p>You hear about results, pickup changes and openings. Quiet days stay quiet.</p>
            <p className="quote-line"><Icon name="bell" size={16} /> {fu?.line || 'No changes yet.'} <SimTag on={fu?.simulated} /></p>
            {s.applications.length > 0 && <ul className="plain">{s.applications.map((a) => <li key={a.id}>{programName(s, a.programId)}: <AppStatusLine app={a} /></li>)}</ul>}
            <div className="demo-inline">
              <span className="small">Demo control</span>
              <button className="btn btn-red" aria-pressed={s.demo.lateOpened} onClick={() => act('Late signup', () => api.admin.late(!s.demo.lateOpened))}>{s.demo.lateOpened ? 'Close Bayview Late Signup' : 'Open Bayview Late Signup'}</button>
            </div>
          </div>
        </section>

        <section className="stop" data-step="second" id="second">
          <div className="plate">
            <h2>It gets better at searching</h2>
            <p>Scout saves what it learns about each website and reads those notes before the next search.</p>
            {s.lessons.length ? <ul className="lessons">{s.lessons.slice(-3).map((l) => <li key={l.id}><p>{l.text}</p><p className="small">Used in {l.used} later {l.used === 1 ? 'search' : 'searches'}</p></li>)}</ul> : <p className="empty">No tips saved yet.</p>}
          </div>
        </section>

        <section className="stop" data-step="pickup" id="pickup">
          <div className="plate">
            <h2>Pickup day</h2>
            {s.applications.map((a) => <PickupCard key={a.id} app={a} s={s} />)}
            {bay ? <Timeline s={s} programId={bay.id} /> : <p className="empty">Your pickup timeline appears once a program accepts you.</p>}
            <p className="small">Bayview is a demo program. Its lottery and pickup are demo data.</p>
          </div>
        </section>
      </main>
    </>
  );
}
