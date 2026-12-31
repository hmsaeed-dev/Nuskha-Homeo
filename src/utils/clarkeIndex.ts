import type { Medicine } from '../types/medicines';
import pages from './clarkePages.json';

// Printed page numbers in J. H. Clarke, A Dictionary of Practical Materia Medica,
// volume I (1900). Entry headings checked against the 1904 companion index.
// These separate bibliographic records have no clinical or prescription IDs.
export const clarkeIndex = [
  { name: 'Aconitum Lycoctonum', abbreviation: 'Ac. l.', clarkePage: 13 },
  { name: 'Ammonium Aceticum', abbreviation: 'Am.ac.', clarkePage: 81 },
  { name: 'Angophora', abbreviation: 'Ago.', clarkePage: 111 },
  { name: 'Aqua Marina', abbreviation: 'Aq. m.', clarkePage: 150 },
  { name: 'Aranearum Tela', abbreviation: 'Ara. t.', clarkePage: 154 },
];

export function withClarkeIndex(directory: Medicine[]): Medicine[] {
  const citations: Record<string, number> = pages;
  const result: Medicine[] = directory.map(m => citations[m.code]
    ? { ...m, clarkePage: citations[m.code] } : m);
  const known = new Set(directory.flatMap(m => [m.name, ...m.aliases, m.commonName ?? ''])
    .map(name => name.trim().toLowerCase()));
  for (const item of clarkeIndex) {
    if (known.has(item.name.toLowerCase())) continue;
    result.push({
      ...item, code: 'clarke-v1-' + item.clarkePage, source: 'clarke',
      aliases: [], commonName: null, symptomCount: 0,
    });
  }
  return result.sort((a,b) => a.name.localeCompare(b.name,'en'));
}
