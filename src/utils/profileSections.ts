import type { Medicine, MedicineProfile, SymptomMedicine } from '../types/medicines';
import { hasEveryTerm, toSearchTerms, toSearchText } from './bookSearch';
import { translateSymptoms } from './translateSymptoms';

export type GradeFilter = 'all' | '1' | '2' | '3';
export type ProfileView = {
  source: Medicine['source'] | 'all';
  query: string;
  grade: GradeFilter | null;
};
export const defaultView: ProfileView = { source: 'all', query: '', grade: null };

// Display labels only. The original title still identifies deep links and the source text.
const labels = new Map(Object.entries({
  Mental: 'Mind',
  Gastric: 'Stomach',
  'Respiratory Organs': 'Respiratory',
  Respiration: 'Respiratory',
  'Urinary Organs': 'Urinary',
  Nervous: 'Nervous System',
  Relationship: 'Relationships',
  Dose: 'Historical dosage',
  'Physiologic Dosage': 'Historical physiologic dosage',
}));

export function profileSections(sections: MedicineProfile['sections'], query: string) {
  const terms = toSearchTerms(query);
  const problem = translateSymptoms(query).problem;
  // A literal English heading may differ from the dictionary target. Never
  // strip non-Latin qualifiers to produce a wider literal search.
  const literal = /^[\x00-\x7f]+$/.test(query) ? toSearchText(query).trim() : '';
  const matches = sections.map((section, index) => ({
    ...section, id: 'section-' + index, label: labels.get(section.title) ?? section.title,
  })).filter(section => {
    if (!query.trim()) return true;
    if (problem || !terms.length) return false;
    const text = toSearchText([section.title, section.label, section.body.replaceAll('**', '')].join(' '));
    return hasEveryTerm(text, terms) || (literal.length > 0 && text.includes(' ' + literal));
  });
  return { matches, terms, problem };
}

export function filterReferences(entries: SymptomMedicine[], grade: GradeFilter, query: string) {
  const parts = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return entries.filter(m => {
    if (grade !== 'all' && String(m.grade) !== grade) return false;
    const words = (m.name + ' ' + m.abbreviation).toLowerCase().split(/[^\p{L}\p{N}]+/u);
    return parts.every(part => words.some(word => word.startsWith(part)));
  });
}
