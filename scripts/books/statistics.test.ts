import assert from 'node:assert/strict';
import test from 'node:test';
import type { Medicine } from '../../src/types/medicines';
import { libraryStatistics, type BookCounts } from '../../src/utils/libraryStatistics';

const empty: BookCounts = { profiles:0, sections:0, crossReferences:0, grades:[], chapters:[] };
const profile: Medicine = { code:'arn', source:'boericke', name:'Arnica Montana',
  abbreviation:'Arn', commonName:null, aliases:['Arnica'], symptomCount:0, clarkePage:10 };

test('missing books have no profiles or links even when the name directory is installed', () => {
  const counts = libraryStatistics([profile], empty);
  assert.equal(counts.entries,1);
  assert.equal(counts.profiles,0);
  assert.equal(counts.unlinked,1);
  assert.equal(counts.consistent,true);
  assert.deepEqual(counts.grades.map(g=>g.links),[0,0,0]);
  assert.equal(libraryStatistics([],empty).entries,0);
});

test('shared citations, historic grades and chapters count independent quantities', () => {
  const counts = libraryStatistics([
    {...profile,symptomCount:3},
    {...profile,code:'kent-merc',source:'kent',aliases:[],symptomCount:2,clarkePage:undefined},
    {...profile,code:'clarke-entry',source:'clarke',aliases:[]},
  ], {
    ...empty,profiles:1,sections:12,
    chapters:[{chapter:'Head',rubrics:1},{chapter:'Mind',rubrics:3}],
    grades:[{grade:1,links:3},{grade:3,links:2}],
  });
  assert.equal(counts.entries,3);
  assert.equal(counts.boericke+counts.kentOnly+counts.clarkeOnly,counts.entries);
  assert.equal(counts.extraCitations,1);
  assert.equal(counts.aliases,1);
  assert.equal(counts.pending,1);
  assert.equal(counts.linked,2);
  assert.equal(counts.links,5);
  assert.equal(counts.rubrics,4);
  assert.equal(counts.chapters[0].chapter,'Mind');
  assert.deepEqual(counts.grades.map(g=>g.links),[2,0,3]);
  assert(counts.consistent);
  assert(!libraryStatistics([profile],counts).consistent);
});
