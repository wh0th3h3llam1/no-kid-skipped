// Document Elf: links each requirement to the 1Password item that covers it and explains why it is needed. Titles only, never contents.
import type { VaultIndexEntry } from '../../shared/types';

const KNOWN: { need: RegExp; item: RegExp; why: string }[] = [
  { need: /address|resid|utility/i, item: /address|utility|lease/i, why: 'Shows you live in the area the program serves.' },
  { need: /medi-?cal|medicaid|benefit|income|snap|ebt/i, item: /medi-?cal|medicaid|benefit|income|pay ?stub|snap/i, why: 'Shows your household qualifies. Usually only the name and date matter.' },
  { need: /birth/i, item: /birth/i, why: 'Shows each child’s age and that you are their parent or guardian.' },
  { need: /school|enrol|report card/i, item: /school|enrol|report card/i, why: 'Shows your child goes to school in the area.' },
  { need: /photo|\bid\b|identification|licen[cs]e|passport/i, item: /photo id|licen[cs]e|passport|\bid card/i, why: 'Shows the person collecting the gifts is the one who applied.' },
];
export function matchDocument(requirement: string, vault: VaultIndexEntry[]): { itemTitle: string | null; why: string } {
  const k = KNOWN.find((x) => x.need.test(requirement));
  const hit = vault.find((v) => v.category !== 'Login' && (k ? k.item.test(v.itemTitle) : v.itemTitle.toLowerCase().includes(requirement.toLowerCase())));
  return { itemTitle: hit?.itemTitle ?? null, why: k?.why ?? 'The program’s page asks for this.' };
}
export const docId = (requirement: string) => requirement.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
