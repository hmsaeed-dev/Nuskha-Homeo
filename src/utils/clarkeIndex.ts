import type { Medicine } from '../types/medicines';
import pages from './clarkePages.json';
import entries from './clarkeEntries.json';

// This reviewed list is independent of database IDs. Multiple names share printed pages.
export const clarkeIndex = entries;
const originalCodes: Record<string, string> = {
  'Ammonium Aceticum': 'clarke-v1-81',
  'Aqua Marina': 'clarke-v1-150',
  'Aranearum Tela': 'clarke-v1-154',
};
const key = (label: string) => label.toLowerCase().replaceAll('æ','ae')
  .replaceAll('œ','oe').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export function withClarkeIndex(directory: Medicine[]): Medicine[] {
  const citations: Record<string, number> = pages;
  const result: Medicine[] = directory.map(m => citations[m.code]
    ? { ...m, clarkePage: citations[m.code] } : m);
  const known = new Set(directory.flatMap(m => [m.name, ...m.aliases, m.commonName ?? '']).map(key));
  for (const item of clarkeIndex) {
    const slug = key(item.name);
    if (known.has(slug)) continue;
    known.add(slug);
    const plain = item.abbreviation.replaceAll('Æ','Ae').replaceAll('æ','ae');
    result.push({
      ...item, code: originalCodes[item.name] ?? 'clarke-' + slug, source: 'clarke',
      aliases: plain === item.abbreviation ? [] : [plain], commonName: null, symptomCount: 0,
    });
  }
  return result.sort((a,b) => a.name.localeCompare(b.name,'en'));
}
