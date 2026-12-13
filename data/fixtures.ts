// Owner: agent C. DEMO DATA ONLY (synthetic family, fictional Bayview portal). Shown in the UI with a "Demo data" label.
import type { Household, Child, ProgramRecord, Gift, Lead, MatchVerdict } from '../shared/types';

export const DEMO_HID = 'demo';

export const demoHousehold = (): Household => ({
  zip: '94103', ageBands: ['4-6', '9-11'], incomeBracket: '25_50k', transport: 'transit', pickupPref: 'evening',
  language: 'en', consentAt: null, onboarded: false,
});

export const demoChildren = (): Child[] => [
  { id: 'child-bear', nickname: 'Little bear', ageBand: '4-6', sizes: 'Kids 5T', wishes: ['a wooden train set', 'a red scarf', 'picture books'], shareWithDonors: false },
  { id: 'child-comet', nickname: 'Comet', ageBand: '9-11', sizes: 'Youth M, shoe 4', wishes: ['a beginner telescope', 'soccer cleats size 4', 'art markers'], shareWithDonors: false },
];

const now = () => new Date().toISOString();

/** What Scout posts when simulated. A real Grok Bot Scout posts the same shape to /api/elf/scout/records. */
export const scoutRecords = (): ProgramRecord[] => [
  {
    id: 'bayview', name: 'Bayview Holiday Toy Portal', url: '/portal/login', checked_at: now(), status: 'open',
    deadline: '2026-12-16', area: 'Bayview, San Francisco', age_limits: '0-12',
    required_docs: ['Photo ID', 'Proof of address'], apply_method: 'online portal',
    pickup: 'Dec 19, 5-7 PM, Bayview Rec Center (T line)', duplicate_rule: null, eligibility_class: 'eligible', helper_pickup: 'yes',
    reason_quote: 'Open to San Francisco families with children ages 0 to 12. Apply online by December 16.', demo: true,
  },
  {
    id: 'harbor', name: 'Harbor Lights Toy Giveaway', url: 'https://example.org/harbor-lights', checked_at: now(), status: 'closed',
    deadline: '2026-12-05', area: 'Embarcadero, San Francisco', age_limits: '0-14', required_docs: ['Photo ID'],
    apply_method: 'online form', pickup: null, duplicate_rule: null, eligibility_class: 'not_eligible',
    reason_quote: 'Registration closed on December 5.', demo: true,
  },
  {
    id: 'hilltop', name: 'Hilltop Family Gift Program', url: 'https://example.org/hilltop-gifts', checked_at: now(), status: 'open',
    deadline: '2026-12-18', area: 'Potrero Hill, San Francisco', age_limits: '0-12', required_docs: ['Proof of address', 'School enrollment letter'],
    apply_method: 'in person', pickup: 'Dec 20, 10 AM-1 PM, Hilltop Community Hall',
    duplicate_rule: 'Families registered with another toy program this season are not eligible.', eligibility_class: 'possibly_eligible',
    reason_quote: 'Families registered with another toy program this season are not eligible.', demo: true,
  },
  {
    id: 'bayview-late', name: 'Bayview Late Signup', url: '/portal/login', checked_at: now(), status: 'not_open_yet',
    deadline: null, area: 'Bayview, San Francisco', age_limits: '0-12', required_docs: ['Photo ID', 'Proof of address'],
    apply_method: 'online portal', pickup: 'Dec 22, 5-7 PM, Bayview Rec Center (T line)', duplicate_rule: null,
    eligibility_class: 'needs_check', reason_quote: null, demo: true,
  },
];

export const LATE_OPEN_QUOTE = 'Late signup is now open for families who missed the first round. Evening pickup on December 22.';

/** What a simulated Match Elf posts (it agrees with the rules in this demo). */
export const matchVerdicts = (): MatchVerdict[] => [
  { programId: 'bayview', verdict: 'eligible', reason: 'ZIP 94103 is in San Francisco and both kids are within ages 0 to 12.', quote: 'Open to San Francisco families with children ages 0 to 12.', by: 'match-elf' },
  { programId: 'harbor', verdict: 'not_eligible', reason: 'Registration closed on December 5.', quote: 'Registration closed on December 5.', by: 'match-elf' },
  { programId: 'hilltop', verdict: 'possibly_eligible', reason: 'Applying to Bayview would rule this program out.', quote: 'Families registered with another toy program this season are not eligible.', by: 'match-elf' },
  { programId: 'bayview-late', verdict: 'needs_check', reason: 'Not open yet, so there is no rule to quote.', quote: null, by: 'match-elf' },
];

export const secondChanceLeads = (): Lead[] => [
  { id: 'lead-three-kings', kind: 'three_kings', title: 'Three Kings Day toy drive', detail: 'Jan 6, 11 AM-2 PM, Mission neighborhood center. Walk-in, no documents listed.', url: 'https://example.org/three-kings', date: '2027-01-06' },
  { id: 'lead-late-excelsior', kind: 'late_drive', title: 'Excelsior late distribution', detail: 'Dec 23, 4-6 PM. Reachable by the 14 bus. Registration opens Dec 20.', url: 'https://example.org/excelsior', date: '2026-12-23' },
  { id: 'lead-harbor-waitlist', kind: 'waitlist', title: 'Harbor Lights waitlist', detail: 'Joined the waitlist. They call families if gifts are left after Dec 18.', url: 'https://example.org/harbor-lights', date: '2026-12-18' },
];

export const GIFTS: Gift[] = [
  { id: 'gift-train', name: 'Wooden train starter set', priceCents: 2800, ageBands: ['0-3', '4-6'], blurb: '20 pieces, figure-eight track.' },
  { id: 'gift-scarf', name: 'Knit scarf and mittens', priceCents: 1400, ageBands: ['0-3', '4-6', '7-8', '9-11'], blurb: 'Warm, washable, in red.' },
  { id: 'gift-books', name: 'Picture book bundle', priceCents: 1800, ageBands: ['0-3', '4-6'], blurb: 'Four picture books, English and Spanish.' },
  { id: 'gift-telescope', name: 'Beginner telescope', priceCents: 3500, ageBands: ['7-8', '9-11', '12-14'], blurb: 'Tabletop, easy to aim at the moon.' },
  { id: 'gift-cleats', name: 'Youth soccer cleats', priceCents: 3200, ageBands: ['7-8', '9-11', '12-14'], blurb: 'Sizes matched at the pickup site.' },
  { id: 'gift-markers', name: 'Art marker set', priceCents: 1200, ageBands: ['4-6', '7-8', '9-11', '12-14'], blurb: '36 washable markers and a sketchbook.' },
];

/** Picks a curated gift for a wish by keyword. */
export function giftForWish(wish: string): string | null {
  const w = wish.toLowerCase();
  const map: [RegExp, string][] = [[/train/, 'gift-train'], [/scarf|mitten/, 'gift-scarf'], [/book/, 'gift-books'], [/telescope|star|space/, 'gift-telescope'], [/cleat|soccer|shoe/, 'gift-cleats'], [/marker|art|draw|paint/, 'gift-markers']];
  for (const [re, id] of map) if (re.test(w)) return id;
  return null;
}

export const YOUR_TURN_FIELDS = ['Parent full name', 'Home address', 'Phone', 'Explain your need (from your 1Password story)'];
