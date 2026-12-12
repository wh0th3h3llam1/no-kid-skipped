import { Link, NavLink } from 'react-router-dom';
import { useWorld } from '../state/world';

export function MotionToggle() {
  const reduced = useWorld((s) => s.reducedMotion);
  const set = useWorld((s) => s.setReducedMotion);
  return <button className="chip-btn" aria-pressed={reduced} onClick={() => set(!reduced)}>{reduced ? 'Motion off' : 'Reduce motion'}</button>;
}

export function Wordmark() { return <Link to="/" className="wordmark">No Kid Skipped</Link>; }

export function AppHeader({ onProof }: { onProof?: () => void }) {
  const connected = useWorld((s) => s.connected);
  const links: [string, string][] = [['/app', 'Workshop'], ['/app/applications', 'Applications'], ['/app/kids', 'Kids'], ['/app/second-chance', 'Second chance'], ['/app/privacy', 'Privacy']];
  return (
    <header className="topbar">
      <Wordmark />
      <nav aria-label="App">
        {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>{label}</NavLink>)}
      </nav>
      <div className="topbar-end">
        <span className={`live ${connected ? 'on' : 'off'}`}>{connected ? 'Live' : 'Reconnecting'}</span>
        <span className="chip">Demo data</span>
        {onProof && <button className="chip-btn" onClick={onProof}>Proof</button>}
        <MotionToggle />
      </div>
    </header>
  );
}

export function PublicHeader() {
  return (
    <header className="topbar">
      <Wordmark />
      <nav aria-label="Site">
        <NavLink to="/give" className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>Give a gift</NavLink>
        <NavLink to="/app" className="nav-link">Parent workshop</NavLink>
      </nav>
      <div className="topbar-end"><span className="chip">Demo data</span><MotionToggle /></div>
    </header>
  );
}
