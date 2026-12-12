// SHARED CONTRACT. Owner: lead. Agents read, never edit; request changes in PROGRESS.md.
// Rule: nothing here may ever hold a password, TOTP secret, document, ID number, legal name or the family story.

export type ElfId = 'scout' | 'match' | 'application' | 'followup' | 'secondchance';
export const ELVES: ElfId[] = ['scout', 'match', 'application', 'followup', 'secondchance'];
export const ELF_NAMES: Record<ElfId, string> = {
  // ids are kept from v1 because the 3D scene is keyed on them: followup = Notifier, secondchance = Document Keeper
  scout: 'Scout Elf', match: 'Match Elf', application: 'Form Elf', followup: 'Notifier Elf', secondchance: 'Document Elf',
};
export type ElfState = 'idle' | 'searching' | 'working' | 'waiting' | 'watching' | 'done' | 'error';
export interface ElfStatus { id: ElfId; state: ElfState; line: string; at: string; simulated?: boolean }

export type ProgramStatus = 'open' | 'closed' | 'not_open_yet' | 'unknown';
export type EligibilityClass = 'eligible' | 'possibly_eligible' | 'not_eligible' | 'needs_check';

/** Privacy Guardian result. 'known' means a recognized address, not proof. */
export interface GuardResult { level: 'known' | 'unverified' | 'blocked'; reasons: string[]; asksTooMuch: string[] }

export interface ProgramRecord {
  id: string;                 // slug, e.g. "bayview"
  name: string;
  url: string;
  checked_at: string;         // ISO
  status: ProgramStatus;
  deadline: string | null;    // ISO date
  area: string;               // e.g. "Bayview, San Francisco"
  age_limits: string;         // e.g. "0-12"
  required_docs: string[];
  apply_method: string;       // "online portal" | "in person" | ...
  pickup: string | null;      // "Dec 19, 5-7 PM, Bayview Rec Center"
  duplicate_rule: string | null;
  eligibility_class: EligibilityClass;
  reason_quote: string | null; // verbatim quote from the official page
  demo: boolean;               // true for mock/demo programs (Bayview portal etc.)
  helper_pickup?: 'yes' | 'no' | null; // may someone else collect the gifts? null = the page doesn't say
  guard?: GuardResult;         // always worked out by the server, never accepted from an agent
  quote_verified?: boolean;    // the server found reason_quote on the page itself
  simulated?: boolean;         // true when posted by the "Simulate (demo)" button, not a real Grok Bot elf
}

export interface CheckResult {
  recordId: string;
  ok: boolean;
  missing: string[];      // field names missing
  unquoted: string[];     // rules without a verbatim quote
  note: string;           // one plain sentence
  model: string | null;
  requestId: string | null;
  cached: boolean;
  source: 'xai' | 'rules_only'; // rules_only when xAI is not configured or failed (shown honestly)
  at: string;
}

export interface MatchVerdict {
  programId: string;
  verdict: EligibilityClass;
  reason: string;          // plain-language
  quote: string | null;
  by: 'match-elf' | 'rules';
  explanationRequestId?: string | null; // xAI request id when explained by xAI
  simulated?: boolean;
}

export type AppStatus = 'draft' | 'sign_in_requested' | 'signed_in' | 'your_turn' | 'waiting_approval' | 'submitted'
  | 'received' | 'accepted' | 'waitlisted' | 'declined' | 'pickup_scheduled';
export interface Application {
  id: string; programId: string; status: AppStatus;
  pickup: string | null; docsNeeded: string[]; yourTurnFields: string[]; // labels the parent fills with 1Password autofill
  maskedEmail: string | null; updatedAt: string; simulated?: boolean;
  fill?: { state: 'filling' | 'ready' | 'failed'; fields: string[]; source: '1password' | 'placeholder'; error: string | null } | null; // field LABELS only
  confirmation?: string | null;
  pickupChoice?: PickupChoice | null; pickupVia?: 'app' | 'grok'; draftMessage?: string | null;
  opSaved?: { ok: boolean; note: string; itemId?: string } | null; // copy of the confirmation in the 1Password "Applications" vault
}
export type PickupChoice = 'self' | 'helper' | 'cant';

/** What the Document Elf remembers: which 1Password item meets a requirement and why. Never contents. */
export interface DocMemory {
  id: string; requirement: string; itemTitle: string | null; why: string; programIds: string[];
  source: '1password' | 'placeholder'; chosenBy: 'elf' | 'grok' | 'parent'; updatedAt: string;
}
/** What Scout learned about a source. Program knowledge only, never family data. */
export interface Lesson { id: string; text: string; url: string | null; at: string; by: 'grok_bot' | 'xai' | 'server'; used: number }

export type ApprovalKind = 'sign_in' | 'submit' | 'share_document' | 'publish_wish';
export interface Approval {
  id: string; kind: ApprovalKind; programId: string | null; elf: ElfId;
  status: 'pending' | 'approved' | 'denied';
  via: '1password' | 'grok' | 'app'; // where the real approval happens; the app mirrors it
  createdAt: string; resolvedAt: string | null; note: string; simulated?: boolean;
  usedAt?: string | null; // a submit approval is good for exactly one submission
}

export type AgeBand = '0-3' | '4-6' | '7-8' | '9-11' | '12-14' | '15-17';
export interface Child { id: string; nickname: string; ageBand: AgeBand; sizes: string; wishes: string[]; shareWithDonors: boolean }
export interface Household {
  zip: string; ageBands: AgeBand[];
  incomeBracket: 'under_25k' | '25_50k' | '50_75k' | 'over_75k' | 'prefer_not';
  transport: 'transit' | 'car' | 'walk'; pickupPref: 'morning' | 'afternoon' | 'evening' | 'any';
  language: 'en' | 'es'; consentAt: string | null; onboarded: boolean;
}
/** What the elves' shared memory may hold. Nothing else. */
export interface ElfProfile {
  zip: string; kids: { ageBand: AgeBand }[]; incomeBracket: Household['incomeBracket'];
  transport: Household['transport']; pickupPref: Household['pickupPref']; language: Household['language'];
  appliedPrograms: string[]; acceptedPrograms: string[];
}

export interface PublicWish { id: string; ageBand: AgeBand; area: string; wish: string; giftId: string | null;
  status: 'pending_review' | 'live' | 'adopted' | 'fulfilled'; anonymizedBy: 'xai' | 'rules_only'; requestId: string | null }
export interface Gift { id: string; name: string; priceCents: number; ageBands: AgeBand[]; blurb: string }
export interface Order { id: string; wishId: string | null; giftId: string; buyer: 'donor' | 'parent'; amountCents: number;
  stripeSessionId: string | null; mode: 'test' | 'live' | 'unconfigured'; status: 'created' | 'paid' | 'shipped_to_site'; createdAt: string }
export interface DocShare { id: string; programId: string; itemName: string; recipientNote: string; expiresAt: string; sharedAt: string }
export interface MaskedEmail { programId: string; address: string }
/** Labels only. NEVER field values. */
export interface VaultIndexEntry { itemTitle: string; category: string; fieldLabels: string[] }
export interface Lead { id: string; kind: 'waitlist' | 'late_drive' | 'three_kings' | 'donor_wish'; title: string; detail: string;
  url: string | null; date: string | null; simulated?: boolean }

export interface Proof {
  xai: { configured: boolean; model: string | null; lastRequestId: string | null; lastAt: string | null; lastCached: boolean; error: string | null };
  opRun: { active: boolean; note: string };           // active = process launched by `op run` (OP_* markers present)
  leakcheck: { matches: number; files: number; at: string } | null;
  vault: { source: 'service_account' | 'unavailable'; entries: VaultIndexEntry[]; error: string | null; documents?: string[]; documentsLocked?: boolean | null };
  stripe: { mode: 'test' | 'live' | 'unconfigured'; lastSessionId: string | null };
  portal: { lastTotpOkAt: string | null; lastLoginAt: string | null };
  notify: { channel: 'grok_bot' | 'app'; lastAt: string | null; error: string | null };
}

export interface Snapshot {
  household: Household; children: Child[];
  programs: ProgramRecord[]; checks: Record<string, CheckResult>; verdicts: Record<string, MatchVerdict>;
  applications: Application[]; approvals: Approval[]; elves: Record<ElfId, ElfStatus>;
  leads: Lead[]; wishes: PublicWish[]; orders: Order[]; docShares: DocShare[]; maskedEmails: MaskedEmail[];
  summary: { text: string; requestId: string | null; at: string | null; source: 'xai' | 'rules_only' } | null;
  documents: DocMemory[]; lessons: Lesson[];
  proof: Proof; demo: { lateOpened: boolean };
}

export type WorldEvent =
  | { type: 'record.added'; record: ProgramRecord }
  | { type: 'record.checked'; result: CheckResult }
  | { type: 'match.verdict'; verdict: MatchVerdict }
  | { type: 'approval.requested'; approval: Approval }
  | { type: 'approval.resolved'; approval: Approval }
  | { type: 'application.updated'; application: Application }
  | { type: 'elf.status'; status: ElfStatus }
  | { type: 'lead.added'; lead: Lead }
  | { type: 'wish.updated'; wish: PublicWish }
  | { type: 'order.updated'; order: Order }
  | { type: 'doc.shared'; share: DocShare }
  | { type: 'summary.updated'; summary: NonNullable<Snapshot['summary']> }
  | { type: 'admin.late'; open: boolean }
  | { type: 'document.updated'; document: DocMemory }
  | { type: 'lesson.added'; lesson: Lesson }
  | { type: 'proof.updated'; proof: Proof }
  | { type: 'reset' };
