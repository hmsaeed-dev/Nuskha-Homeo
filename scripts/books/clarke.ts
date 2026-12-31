import { makeScreen, normalizeLabel as normal } from './clarkeScreen';
﻿import { withClarkeIndex } from '../../src/utils/clarkeIndex';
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
// The 1925 scan interleaves columns. Use only whole labels, never nearby numbers.
const extraFile = path.join(RAW_DIR,'clarke','dictionary-1925-labels.json');
const extraRows: [number,string][] = read(extraFile);
const extra = new Map<string,number[]>();
for (const [row,label] of extraRows) {
  if (!Number.isInteger(row) || !label.trim()) throw Error('Invalid 1925 index row');
  const key = normal(label);
  extra.set(key,[...(extra.get(key) ?? []),row]);
}
const candidates = records.filter(r => !r.codes.length);
const screen = makeScreen(identities);
const peers = makeScreen(new Map(candidates.map(r => [r.key,new Set<string>()])));
// Review both ends of explicit "see" references against registered names.
const redirects = new Map<string,Set<string>>();
for (const {label} of review) {
  const match = /^(.+?) *\(see (.+)\)$/i.exec(label);
  if (!match) continue;
  for (const [from,to] of [[match[1],match[2]],[match[2],match[1]]]) {
    const codes = identities.get(normal(from));
    if (codes) redirects.set(normal(to),new Set([...(redirects.get(normal(to)) ?? []),...codes]));
  }
}
const queue = candidates.map(({key,hits}) => {
  const rows1925 = extra.get(key) ?? [];
  const flags = screen(key);
  const related = redirects.get(key);
  if (related) flags.push({reason:'index redirect',label:key,codes:[...related]});
  const variants = peers(key);
  const dictionary = hits.filter(h => h.source === 'dictionary');
  const repertory = hits.filter(h => h.source === 'repertory');
  const paired = repertory.length === 1 && dictionary.length + rows1925.length === 1;
  const status = flags.length ? 'registry-review' : variants.length ? 'variant-review' :
    !paired ? 'source-review' : 'paired';
  return {key,hits,rows1925,flags,variants,status};
});
// Comparison never promotes names. Verify every shipped index entry against both sources.
const citations = withClarkeIndex(directory).filter(m => m.clarkePage || m.source === 'clarke');
for (const entry of citations) {
  const key = normal(entry.name);
  const match = records.find(r => r.key === key);
  const source = entry.clarkePage
    ? match?.hits.some(h => h.source === 'dictionary' && Number(h.value) === entry.clarkePage)
    : extra.has(key);
  const companion = match?.hits.some(h => h.source === 'repertory' &&
    (entry.source !== 'clarke' || h.value === entry.abbreviation));
  const screened = entry.source !== 'clarke' || queue.some(r => r.key === key && r.status === 'paired');
  if (!source || !companion || !screened) throw Error('Recheck Clarke citation for '+entry.code);
}
const screening = {
  scanned:queue.length,
  matched1925:queue.filter(r => r.rows1925.length).length,
  ...Object.fromEntries(['registry-review','variant-review','source-review','paired']
    .map(status => [status,queue.filter(r => r.status===status).length]))
};
fs.writeFileSync(path.join(BOOKS_DIR,'clarke-screening.json'), JSON.stringify({
  source:'https://ccrhindia.ayush.gov.in/sites/default/files/2023-06/J.H%20Clarke.2.pdf#page=8',
  sha256:createHash('sha256').update(fs.readFileSync(extraFile)).digest('hex'),
  screening,queue
},null,2)+'\n');
console.log(screening);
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
