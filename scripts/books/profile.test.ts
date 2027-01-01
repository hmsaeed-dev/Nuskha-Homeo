import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { profileSections, filterReferences } from '../../src/utils/profileSections';
import type { SymptomMedicine } from '../../src/types/medicines';
import type { BoerickeEntry } from './parse';
import { BOERICKE_JSON } from './paths';

test('original headings and text survive display normalization and filtered navigation', () => {
  const sections = [
    {title:'Mental',body:'Restless at **night**'},
    {title:'Mind',body:'Morning'},
    {title:'Dose',body:'Original wording'},
  ];
  const result = profileSections(sections,'mind').matches;
  assert.deepEqual(result.map(s=>s.label),['Mind','Mind']);
  assert.deepEqual(result.map(s=>s.title),['Mental','Mind']);
  assert.equal(profileSections(sections,'mental').matches.length,1);
  assert.equal(profileSections(sections,'historical dosage').matches[0].id,'section-2');
  assert.equal(profileSections(sections,'morning').matches[0].id,'section-1');
  assert.equal(profileSections(sections,'night').matches[0].body,sections[0].body);
  assert.equal(profileSections(sections,'morning cough').matches.length,0);
  assert.equal(profileSections(sections,'night unknown').matches.length,0);
  assert.equal(profileSections(sections,'').matches.length,3);
});

test('all local profiles retain section order, identifiers and original wording', () => {
  const profiles: BoerickeEntry[] = JSON.parse(readFileSync(BOERICKE_JSON,'utf8'));
  for (const p of profiles) {
    const sections = p.sections.map(({title,text})=>({title,body:text}));
    if (p.introduction) sections.unshift({title:'Introduction',body:p.introduction});
    const { matches } = profileSections(sections,'');
    assert.deepEqual(matches.map(({title,body})=>({title,body})),sections,p.code);
    assert.equal(new Set(matches.map(s=>s.id)).size,sections.length);
  }
});

test('name and grade filters intersect and reset without changing source rows', () => {
  const entries: SymptomMedicine[] = [
    {code:'nux-v',name:'Nux Vomica',abbreviation:'Nux-v',grade:3,hasProfile:true},
    {code:'nux-m',name:'Nux Moschata',abbreviation:'Nux-m',grade:2,hasProfile:true},
    {code:'gent-c',name:'Gentiana Cruciata',abbreviation:'Gent-c',grade:1,hasProfile:false},
  ];
  assert.deepEqual(filterReferences(entries,'all','nux'),entries.slice(0,2));
  assert.deepEqual(filterReferences(entries,'3','NUX.V.'),[entries[0]]);
  assert.deepEqual(filterReferences(entries,'1','gent c'),[entries[2]]);
  assert.deepEqual(filterReferences(entries,'2','nux v'),[]);
  assert.deepEqual(filterReferences(entries,'all',''),entries);
});
