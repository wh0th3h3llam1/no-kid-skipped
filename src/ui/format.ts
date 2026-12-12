import type { AppStatus, EligibilityClass, ProgramStatus, ElfId, ElfState, ApprovalKind, Snapshot } from '../../shared/types';
import type { IconName } from './Icon';

export const statusLabel: Record<ProgramStatus, string> = { open: 'Open', closed: 'Closed', not_open_yet: 'Not open yet', unknown: 'Status unknown' };
export const verdictLabel: Record<EligibilityClass, string> = { eligible: 'Eligible', possibly_eligible: 'Possibly eligible', not_eligible: 'Not eligible', needs_check: 'Needs a check' };
export const verdictTone: Record<EligibilityClass, 'ok' | 'warn' | 'bad' | 'muted'> = { eligible: 'ok', possibly_eligible: 'warn', not_eligible: 'bad', needs_check: 'muted' };
export const appLabel: Record<AppStatus, string> = {
  draft: 'Being prepared', sign_in_requested: 'Waiting for sign-in approval', signed_in: 'Signed in, filling safe fields',
  your_turn: 'Your turn: fill with 1Password', waiting_approval: 'Waiting for your submit approval', submitted: 'Submitted',
  received: 'Received (demo)', accepted: 'Accepted', waitlisted: 'Waitlisted', declined: 'Declined', pickup_scheduled: 'Pickup scheduled',
};
export const approvalLabel: Record<ApprovalKind, string> = { sign_in: 'Sign in to the portal', submit: 'Submit the application', share_document: 'Share a document', publish_wish: 'Publish a wish' };
export const elfIcon: Record<ElfId, IconName> = { scout: 'search', match: 'scale', application: 'pen', followup: 'bell', secondchance: 'gift' };
export const elfOrb: Record<ElfId, 'searching' | 'solving' | 'working' | 'breathing' | 'weaving'> = { scout: 'searching', match: 'solving', application: 'working', followup: 'breathing', secondchance: 'weaving' };
export const elfStateLabel: Record<ElfState, string> = { idle: 'Idle', searching: 'Searching', working: 'Working', waiting: 'Waiting for you', watching: 'Watching', done: 'Done', error: 'Stopped' };
export const ageBandLabel = (b: string) => `ages ${b.replace('-', '–')}`;

export function time(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function day(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
export const money = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
export const programName = (s: Snapshot | null, id: string | null) => s?.programs.find((p) => p.id === id)?.name ?? id ?? 'a program';
