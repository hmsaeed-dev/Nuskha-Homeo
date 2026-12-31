import type { Medicine } from '../types/medicines';

// Kent index variants for the explicit SAME_REMEDY mappings in scripts/books/parse.ts.
// Keep display names and stored prescription identifiers unchanged.
export const referenceAliases: Record<string, string[]> = {
  'aml-ns': ['Amyl Nitrite', 'Aml-n'],
  'bor-ac': ['Boracicum Acidum'],
  aphis: ['Chenopodium Glauci Aphis', 'Chen'],
  get: ['Gettisburg Water'],
  'lac-ac': ['Lactic Acid', 'Lact-ac'],
  // Additional forms already recognized in Boericke text by materiaMedica.ts.
  'ant-t': ['Tart emet'],
  'all-c': ['Cepa'],
  'nit-ac': ['Nitr ac'],
  'sul-ac': ['Sulph ac'],
  glon: ['Glonoine'],
  iod: ['Iodine'],
  sil: ['Silica'],
};

// Phase 2 keeps same-code conflicts under kent-* and these stem-only matches separate.
const stemCandidates = new Set(['ant-s', 'ars-s-r', 'aur-m', 'nat-a', 'sang-n']);

export function pendingIdentity(medicine: Medicine) {
  return medicine.source === 'kent' &&
    (medicine.code.startsWith('kent-') || stemCandidates.has(medicine.code));
}

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function buildDirectory(
  entries: Omit<Medicine, 'aliases'>[],
  aliases: { code: string; alias: string }[]
): Medicine[] {
  const byCode = new Map(entries.map(entry => [entry.code, {...entry, aliases: [] as string[]}]));
  const occupied = new Set<string>();
  for (const entry of entries) {
    for (const name of [entry.name, entry.abbreviation, entry.commonName]) {
      if (name) occupied.add(key(name));
    }
  }
  for (const {code, alias} of aliases) {
    const entry = byCode.get(code);
    if (!entry) continue;
    entry.aliases.push(alias);
    occupied.add(key(alias));
  }
  for (const [code, extras] of Object.entries(referenceAliases)) {
    const entry = byCode.get(code);
    if (entry?.source !== 'boericke') continue;
    for (const alias of extras) {
      if (occupied.has(key(alias))) continue;
      entry.aliases.push(alias);
      occupied.add(key(alias));
    }
  }
  return [...byCode.values()];
}
