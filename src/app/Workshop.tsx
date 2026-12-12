// The parent's home: the 3D sorting workshop behind a scroll story of live plates.
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useWorld } from '../state/world';
import { api } from '../state/api';
import { WorkshopScene } from '../ui/SceneSlot';
import { ElfFeed, ElfRail } from '../ui/Elves';
import { Icon } from '../ui/Icon';
import { useStepTriggers } from '../ui/smooth';
import { day, programName, time } from '../ui/format';
import { act, ApprovalCard, AppStatusLine, DocShareForm, ProgramList, SimTag, Timeline, Verdict, YourTurn } from './parts';

export function Workshop() {
  const s = useWorld((st) => st.snap);
  const setFocus = useWorld((st) => st.setFocus);
  useStepTriggers([Boolean(s)]);

  if (!s) return (<><WorkshopScene mode="app" /><main id="main" className="story"><section className="stop"><div className="plate"><p>Opening the workshop.</p></div></section></main></>);

  const pending = s.approvals.filter((a) => a.status === 'pending');
  const yourTurn = s.applications.filter((a) => a.status === 'your_turn');
  const bay = s.programs.find((p) => p.id === 'bayview') ?? s.programs.find((p) => s.verdicts[p.id]?.verdict === 'eligible');
  const eligibleNoApp = s.programs.filter((p) => s.verdicts[p.id]?.verdict === 'eligible' && p.status === 'open' && !s.applications.some((a) => a.programId === p.id));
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
            <p className="lede">{s.summary?.text ?? 'Five elves look for holiday toy programs. You approve every step.'}</p>
            {s.summary && <p className="small">{s.summary.source === 'xai' ? `Written by xAI${s.summary.requestId ? `, request ${s.summary.requestId}` : ''}` : 'Rules-only summary (xAI not configured)'}{s.summary.at ? `, ${time(s.summary.at)}` : ''}</p>}
            <div className="row">
              <button className="btn btn-dark" onClick={() => act('Summary', () => api.refreshSummary())}>Refresh today's summary</button>
              {!s.household.onboarded && <Link className="btn btn-ghost" to="/start">Finish setup</Link>}
            </div>
          </div>
        </section>

        <section className="stop" data-step="find" id="find">
          <div className="plate">
            <h2>{s.programs.length ? `Scout found ${s.programs.length} program${s.programs.length === 1 ? '' : 's'}` : 'Scout is looking'}</h2>
            <p>Read from official pages. Every rule comes with its quote. Pick one to see it on the belt.</p>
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
            <h2>Only three facts leave home</h2>
            <div className="two-col">
              <div><h3 className="h-sm"><Icon name="upload" size={16} /> Shared with programs</h3>
                <ul className="plain"><li>ZIP {s.household.zip}</li><li>Household of {s.household.ageBands.length + 1}</li><li>{s.household.ageBands.map((b) => `ages ${b.replace('-', '–')}`).join(' and ')}</li></ul></div>
              <div><h3 className="h-sm"><Icon name="lock" size={16} /> Stays in 1Password</h3>
                <ul className="plain struck"><li>Names and birthdates</li><li>Documents and ID numbers</li><li>Your family story</li></ul></div>
            </div>
            {bay && <p className="bring"><Icon name="doc" size={16} /> Bring to pickup: {bay.required_docs.join(', ') || 'nothing listed'}.</p>}
            <button className="linklike" onClick={() => setFocus({ kind: 'drawer' })}>See the locked drawer</button>
          </div>
        </section>

        <section className="stop" data-step="approve" id="approve">
          <div className="plate plate-wide">
            <h2>The safe never opens for an elf</h2>
            <p>Application Elf asks to sign in. You approve on your phone, 1Password fills the login and one-time code, and the elf gets a sealed, signed-in page.</p>
            {eligibleNoApp.map((p) => <div key={p.id} className="row"><span>{p.name} is eligible and open.</span><button className="btn btn-dark btn-sm" onClick={() => act('Starting', () => api.startApplication(p.id)).then((ok) => ok && toast('Application Elf is on it'))}>Ask Application Elf to apply</button></div>)}
            {pending.length === 0 && yourTurn.length === 0 && !eligibleNoApp.length && <p className="empty">No approvals waiting.</p>}
            {pending.map((a) => <ApprovalCard key={a.id} a={a} s={s} />)}
            {yourTurn.map((a) => <YourTurn key={a.id} app={a} s={s} />)}
            {s.applications.length > 0 && (
              <details className="details"><summary>Share a document with a program</summary><DocShareForm programs={s.programs.filter((p) => s.applications.some((a) => a.programId === p.id))} /></details>
            )}
            {s.docShares.length > 0 && <ul className="plain small">{s.docShares.map((d) => <li key={d.id}>{d.itemName} shared with {d.recipientNote} for {programName(s, d.programId)}, expires {day(d.expiresAt)}</li>)}</ul>}
          </div>
        </section>

        <section className="stop" data-step="watch" id="watch">
          <div className="plate">
            <h2>Follow-up reports only changes</h2>
            <p>A routine re-checks every program and messages your phone. Quiet days stay quiet.</p>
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
            <h2>When a program is full</h2>
            <p>Second-Chance Elf joins waitlists, finds late and Three Kings Day drives, and, only if you say so, lets a donor give a wish.</p>
            {s.leads.length ? <ul className="leads">{s.leads.map((l) => <li key={l.id}><strong>{l.title}</strong>{l.date ? `, ${day(l.date)}` : ''}<p className="small">{l.detail}</p><SimTag on={l.simulated} /></li>)}</ul> : <p className="empty">No second chances needed yet.</p>}
            <Link className="btn btn-ghost" to="/app/second-chance">Share wishes with donors</Link>
          </div>
        </section>

        <section className="stop" data-step="pickup" id="pickup">
          <div className="plate">
            <h2>{bay?.pickup ? bay.pickup.split(',').slice(0, 2).join(',') : 'Pickup day'}</h2>
            {bay ? <Timeline s={s} programId={bay.id} /> : <p className="empty">Your pickup timeline appears once a program accepts you.</p>}
            <p className="small">Received and pickup steps on the Bayview portal are demo data.</p>
          </div>
        </section>
      </main>
    </>
  );
}
