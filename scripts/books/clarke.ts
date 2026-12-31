import { withClarkeIndex } from '../../src/utils/clarkeIndex';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { BOOKS_DIR, RAW_DIR, BOERICKE_JSON, KENT_JSON } from './paths';
import { requireValidBooks, type KentBook } from './validation';
import type { BoerickeEntry } from './parse';
import { buildDirectory } from '../../src/utils/medicineDirectory';

const sources = {
  dictionary: 'https://ccrhindia.ayush.gov.in/sites/default/files/2023-06/J.H%20Clarke.1.pdf#page=9',
  repertory: 'https://homeoexpress.com/media/2024/05/J.-H-Clarke-Dictionary-of-MM-Clinical_repertory.pdf#page=16',
};
const normal = (text: string) => text.trim().toLowerCase()
  .replaceAll('æ','ae').replaceAll('œ','oe').replace(/\s+/g,' ');
const read = (file: string) => JSON.parse(fs.readFileSync(file,'utf8'));
const profiles: BoerickeEntry[] = read(BOERICKE_JSON);
const kent: KentBook = read(KENT_JSON);
requireValidBooks(profiles,kent);
const seed = fs.readFileSync('src/db/migrations/002_remedy_list.sql','utf8');
const names = Array.from(seed.matchAll(/\(N'([^']+)', N'([^']+)', N'([^']+)'\)/g),
  ([,code,name,abbreviation]) => ({code,name,abbreviation}));
const aliases = Array.from(seed.matchAll(/^ {2}\(N'([^']+)', N'([^']+)'\)/gm),
  ([,code,alias]) => ({code,alias}));
const common = new Map(profiles.map(p => [p.code,p.commonName]));
const directory = buildDirectory([...names,...kent.remedies].map(entry => ({
  ...entry, source: common.has(entry.code) ? 'boericke' : 'kent',
  commonName: common.get(entry.code) ?? null, symptomCount: 0
})),aliases);
const identities = new Map<string,Set<string>>();
for (const entry of directory) {
  // Abbreviations are source-specific and cannot establish identity.
  for (const spelling of [entry.name,entry.commonName,...entry.aliases]) {
    if (!spelling) continue;
    const key = normal(spelling);
    const ids = identities.get(key) ?? new Set<string>();
    ids.add(entry.code);
    identities.set(key,ids);
  }
}

type Hit = {source: keyof typeof sources; row: number; label: string; value: string};
const index = new Map<string,Hit[]>();
const review: Hit[] = [];
const files = [];
for (const source of ['dictionary','repertory'] as const) {
  const name = source === 'dictionary' ? 'dictionary-1900.json' : 'repertory-1904.json';
  const file = path.join(RAW_DIR,'clarke',name);
  const rows = read(file);
  if (!Array.isArray(rows) || !rows.length) throw Error('Empty index '+name);
  files.push({name, rows:rows.length, sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')});
  for (const tuple of rows) {
    if (!Array.isArray(tuple) || tuple.length !== 3 || !Number.isInteger(tuple[0]) ||
        typeof tuple[1] !== 'string' || !tuple[1].trim() || typeof tuple[2] !== 'string')
      throw Error('Malformed index row in '+name);
    const [row,label,value] = tuple;
    const hit = {source,row,label,value};
    if (!/^[\p{L}][\p{L} '-]*$/u.test(label) || /\b(see|including)\b/i.test(label) ||
        (source === 'dictionary' && !/^[1-9]\d*$/.test(value))) {
      review.push(hit);
      continue;
    }
    const key = normal(label);
    index.set(key,[...(index.get(key) ?? []),hit]);
  }
}
const records = [...index].sort(([a],[b]) => a.localeCompare(b,'en')).map(([key,hits]) => {
  const codes = [...(identities.get(key) ?? [])];
  const both = new Set(hits.map(h => h.source)).size === 2;
  const canonical = directory.some(m => normal(m.name) === key);
  const status = codes.length > 1 ? 'ambiguous' : codes.length === 1
    ? canonical ? 'canonical' : 'alias' : both ? 'twoIndexCandidate' : 'singleIndexCandidate';
  return {key,status,codes,hits};
});
// A matching label is only a lead. Only the hand-checked page list ships.
const citations = withClarkeIndex(directory).filter(m => m.clarkePage);
for (const entry of citations) {
  const match = records.find(r => r.key === normal(entry.name));
  if (!match?.hits.some(h => h.source === 'dictionary' && Number(h.value) === entry.clarkePage) ||
      !match.hits.some(h => h.source === 'repertory' &&
        (entry.source !== 'clarke' || h.value === entry.abbreviation))) {
    throw Error('Recheck Clarke citation for '+entry.code);
  }
}
const summary = {
  citedRecords:citations.length, indexOnly:citations.filter(m => m.source === 'clarke').length,
  registry:directory.length,labels:records.length,reviewRows:review.length,
  uniqueMatchedCodes:new Set(records.flatMap(r => r.codes.length === 1 ? r.codes : [])).size,
  ...Object.fromEntries(['canonical','alias','ambiguous','twoIndexCandidate','singleIndexCandidate']
    .map(status => [status,records.filter(r => r.status === status).length]))
};
if (records.reduce((n,r) => n+r.hits.length,review.length) !== files.reduce((n,f) => n+f.rows,0))
  throw Error('Index row accounting failed');
fs.writeFileSync(path.join(BOOKS_DIR,'clarke-comparison.json'),
  JSON.stringify({sources,files,summary,records,review},null,2)+'\n');
console.log(summary);
