import { withClarkeIndex, clarkeIndex } from '../../src/utils/clarkeIndex';
﻿import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { buildDirectory, referenceAliases, pendingIdentity } from '../../src/utils/medicineDirectory';
import { searchRemedies } from '../../src/utils/remedySearch';
import { createMedicineFinder } from '../../src/utils/materiaMedica';
import { BOERICKE_JSON, KENT_JSON } from './paths';
import type { BoerickeEntry } from './parse';
import type { KentBook } from './validation';

test('directory preserves source IDs, names and aliases across both books', () => {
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
  assert.equal(directory.length,profiles.length+kent.remedies.length);
  assert(directory.filter(m => m.source === 'kent').every(m => m.symptomCount > 0));
  const library = withClarkeIndex(directory);
  assert.equal(library.length,directory.length+clarkeIndex.length);
  const candidates = library.map(m => ({...m,aliases:m.commonName ? [...m.aliases,m.commonName] : m.aliases,timesPrescribed:0}));
  for (const [code,extras] of Object.entries(referenceAliases)) {
    for (const alias of extras) {
      assert(searchRemedies(candidates,alias,60).some(m => m.remedy.code === code),alias);
    }
  }
  for (const item of library.filter(m => m.source === 'clarke')) {
    for (const query of [item.name,item.abbreviation,...item.aliases]) {
      assert(searchRemedies(candidates,query,60).some(m => m.remedy.code === item.code),query);
    }
  }
  const find = createMedicineFinder(directory.filter(m => m.source === 'boericke'));
  assert.equal(find('Merc'),'merc');
  assert.equal(searchRemedies(candidates,'Mercurius Vivus')[0].remedy.code,'kent-merc');
  assert(directory.some(m => m.code === 'gent-c' && m.source === 'kent'));
  assert.equal(directory.filter(pendingIdentity).length,20);
  assert.equal(directory.reduce((n,m) => n+m.aliases.length,0)-aliases.length,12);
});

test('an added alias cannot take an existing abbreviation or common name', () => {
  const first = {code:'aml-ns',name:'Amylenum Nitrosum',abbreviation:'Aml-ns',
    commonName:null,source:'boericke' as const,symptomCount:0};
  const [entry] = buildDirectory([first,{...first,code:'other',name:'Other',
    abbreviation:'Aml.N',commonName:'Amyl Nitrite'}],[]);
  assert.deepEqual(entry.aliases,[]);
});
