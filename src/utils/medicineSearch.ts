import type { Medicine } from '../types/medicines';
import { boundedDistance } from './boundedDistance';

function normalize(text: string) {
  const words = text.toLowerCase().replaceAll('æ', 'ae').replaceAll('œ', 'oe')
    .normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) ?? [];
  return { words, joined: words.join('') };
}

type Query = ReturnType<typeof normalize>;
type Field = Query & { kind: 'name' | 'abbreviation' | 'alias'; label: string };
export type NameMatch = { medicine: Medicine; matched?: string; score: number; suggested: boolean };

function scoreField(field: Field, query: Query) {
  if (field.joined === query.joined) {
    return field.kind === 'name' ? 100 : field.kind === 'abbreviation' ? 95 : 90;
  }
  if (field.joined.startsWith(query.joined)) return field.kind === 'alias' ? 75 : 80;
  for (let start = 0; start + query.words.length <= field.words.length; start++) {
    if (query.words.every((word, i) => field.words[start + i].startsWith(word))) {
      return start === 0 ? 70 : 60;
    }
  }
  return 0;
}

/** Build once per directory. Prescription frequency only breaks equal relevance scores. */
export function createMedicineSearch(medicines: Medicine[], usage: ReadonlyMap<string, number> = new Map()) {
  const index = medicines.map(medicine => {
    const fields: Field[] = [];
    function add(kind: Field['kind'], label: string) {
      const normalized = normalize(label);
      if (normalized.joined) fields.push({ kind, label, ...normalized });
    }
    add('name', medicine.name);
    add('abbreviation', medicine.abbreviation);
    for (const alias of medicine.aliases) add('alias', alias);
    if (medicine.commonName) add('alias', medicine.commonName);
    return { medicine, fields };
  });

  return (text: string, limit = 60): NameMatch[] => {
    const query = normalize(text);
    if (!query.joined || limit <= 0) return [];
    const matches: NameMatch[] = [];
    function collect(suggested: boolean) {
      const compact = query.joined.replace(/([a-z])\1+/g, '$1');
      for (const { medicine, fields } of index) {
        let score = 0;
        let matched: string | undefined;
        for (const field of fields) {
          let value: number;
          if (suggested) {
            if (field.kind === 'abbreviation' || field.joined.length < 5 ||
                field.joined[0] !== query.joined[0] || /\d/.test(field.joined)) continue;
            // Two omitted doubled letters are common in longer names (Beladona).
            const doubled = query.joined.length >= 8 && field.joined.replace(/([a-z])\1+/g, '$1') === compact;
            const edits = query.joined.length >= 10 || doubled ? 2 : 1;
            const distance = boundedDistance(query.joined, field.joined, edits);
            value = distance <= edits ? 65 - 10 * distance : 0;
          } else {
            value = scoreField(field, query);
          }
          if (value > score) {
            score = value;
            matched = field.kind === 'alias' ? field.label : undefined;
          }
        }
        if (score) matches.push({ medicine, matched, score, suggested });
      }
    }
    collect(false);
    // Never blend spelling guesses with literal hits or correct a short abbreviation.
    if (!matches.length && /^[a-z]{5,64}$/.test(query.joined)) collect(true);
    return matches.sort((a,b) =>
      b.score - a.score ||
      (usage.get(b.medicine.code) ?? 0) - (usage.get(a.medicine.code) ?? 0) ||
      a.medicine.name.localeCompare(b.medicine.name, 'en') ||
      a.medicine.code.localeCompare(b.medicine.code, 'en')
    ).slice(0, limit);
  };
}
