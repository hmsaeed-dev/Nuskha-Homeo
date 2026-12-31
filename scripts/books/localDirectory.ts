import fs from 'node:fs';
import { buildDirectory } from '../../src/utils/medicineDirectory';
import { BOERICKE_JSON, KENT_JSON } from './paths';
import type { BoerickeEntry } from './parse';
import type { KentBook } from './validation';

export function localDirectory() {
  const seed = fs.readFileSync('src/db/migrations/002_remedy_list.sql','utf8');
  const profiles: BoerickeEntry[] = JSON.parse(fs.readFileSync(BOERICKE_JSON,'utf8'));
  const kent: KentBook = JSON.parse(fs.readFileSync(KENT_JSON,'utf8'));
  const common = new Map(profiles.map(p => [p.code,p.commonName]));
  const names = Array.from(seed.matchAll(/\(N'([^']+)', N'([^']+)', N'([^']+)'\)/g),
    ([,code,name,abbreviation]) => ({code,name,abbreviation}));
  const aliases = Array.from(seed.matchAll(/^ {2}\(N'([^']+)', N'([^']+)'\)/gm),
    ([,code,alias]) => ({code,alias}));
  const counts = new Map<string,number>();
  for (const r of kent.rubrics) {
    for (const [code] of r.remedies) counts.set(code,(counts.get(code) ?? 0)+1);
  }
  const directory = buildDirectory([...names,...kent.remedies].map(entry => ({
    ...entry, source: common.has(entry.code) ? 'boericke' : 'kent',
    commonName: common.get(entry.code) ?? null, symptomCount: counts.get(entry.code) ?? 0
  })),aliases);
  return { directory, profiles, kent, aliases };
}
