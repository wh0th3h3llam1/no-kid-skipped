// Owner: agent C. Deterministic eligibility. xAI may explain a verdict but never changes it.
import type { ProgramRecord, ElfProfile, MatchVerdict, AgeBand, EligibilityClass } from '../../shared/types';

const bandRange = (b: AgeBand): [number, number] => { const [a, z] = b.split('-').map(Number); return [a, z]; };

/** Parses "0-12", "ages 0 to 12", "under 13". Returns null when unreadable. */
export function parseAgeLimits(s: string): [number, number] | null {
  const m = s.match(/(\d+)\s*(?:-|to|–)\s*(\d+)/); if (m) return [Number(m[1]), Number(m[2])];
  const u = s.match(/under\s*(\d+)/i); if (u) return [0, Number(u[1]) - 1];
  return null;
}

/** Today in Pacific time, as YYYY-MM-DD (deadlines are posted as local dates). */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
export const isPast = (d: string | null) => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d) && d.slice(0, 10) < today());

// shortcut: Bay Area ZIP prefixes only. Anything else becomes "needs a check", never "eligible".
const CITY: [RegExp, RegExp, string][] = [
  [/^941/, /san francisco|\bsf\b/i, 'San Francisco'], [/^95[01]/, /san jos[eé]|santa clara/i, 'San Jose'],
  [/^946/, /oakland|alameda county/i, 'Oakland'], [/^947/, /berkeley|alameda county/i, 'Berkeley'], [/^94[04]/, /san mateo|peninsula|san bruno/i, 'San Mateo County'],
];
const WIDE = /bay area|california|statewide|nationwide/i;

export function ruleVerdict(r: ProgramRecord, p: ElfProfile, others: ProgramRecord[]): MatchVerdict {
  const v = (verdict: EligibilityClass, reason: string, quote: string | null = r.reason_quote): MatchVerdict => ({ programId: r.id, verdict, reason, quote, by: 'rules' });
  if (r.status === 'closed') return v('not_eligible', r.deadline ? `Registration closed on ${fmt(r.deadline)}.` : 'Registration is closed.');
  if (isPast(r.deadline)) return v('not_eligible', `The deadline was ${fmt(r.deadline!.slice(0, 10))}, so this program is closed.`);
  if (r.status === 'not_open_yet') return v('needs_check', 'Not open yet, so there is no rule to quote. Scout Elf will check it again.');
  if (r.status === 'unknown') return v('needs_check', 'Open status was not on the page. A person should check.');
  const lim = parseAgeLimits(r.age_limits || '');
  if (lim && p.kids.length) {
    const fits = p.kids.filter((k) => { const [a, z] = bandRange(k.ageBand); return a <= lim[1] && z >= lim[0]; });
    if (!fits.length) return v('not_eligible', `Ages ${lim[0]} to ${lim[1]} only; your kids are outside that range.`);
    if (fits.length < p.kids.length) return v('possibly_eligible', `Only some of your kids fit ages ${lim[0]} to ${lim[1]}.`);
  }
  const city = CITY.find(([zip]) => zip.test(p.zip));
  if (!WIDE.test(r.area) && !(city && city[1].test(r.area))) {
    return v('needs_check', r.area ? `This program serves ${r.area}. Check that it accepts families in ${city ? city[2] : `ZIP ${p.zip}`}.` : 'The page does not say which area it serves. A person should check.');
  }
  if (r.duplicate_rule) {
    const other = p.appliedPrograms.find((id) => id !== r.id)
      ?? others.find((o) => o.id !== r.id && o.status === 'open' && !o.duplicate_rule)?.id;
    if (other) {
      const name = others.find((o) => o.id === other)?.name ?? other;
      return v('possibly_eligible', `Conflicts with ${name}: this program excludes families registered with another toy program.`, r.duplicate_rule);
    }
  }
  if (!r.reason_quote) return v('needs_check', 'No quoted rule on the page yet.');
  return v('eligible', `ZIP ${p.zip} and your kids' ages fit the posted rules.`);
}

function fmt(d: string) { const t = new Date(d + 'T12:00:00'); return isNaN(+t) ? d : t.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); }
