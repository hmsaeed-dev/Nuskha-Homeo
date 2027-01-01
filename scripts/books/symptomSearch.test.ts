import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSearchText, hasEveryTerm, toSearchTerms, markTerms } from '../../src/utils/bookSearch';
import { parseSymptoms } from '../../src/utils/parseSymptoms';
import vocabulary from '../../src/utils/symptomVocabulary.json';
import { KENT_JSON } from './paths';
import type { KentBook } from './validation';

test('every phrase resolves to its English query', () => {
  for (const row of vocabulary) {
    for (const label of [row.query,...row.english]) {
      assert.deepEqual(parseSymptoms(label).words,row.query.split(' '),label);
      assert.deepEqual(toSearchTerms(label),toSearchTerms(row.query),label);
    }
  }
});

test('every vocabulary target has a matching Kent path', () => {
  const kent: KentBook = JSON.parse(fs.readFileSync(KENT_JSON,'utf8'));
  const paths: string[] = [];
  for (const r of kent.rubrics) {
    paths.push((r.parent === null ? toSearchText(r.chapter) : paths[r.parent]) + toSearchText(r.text));
  }
  const missing = vocabulary.filter(row => {
    const terms = toSearchTerms(row.query);
    return !terms.length || !paths.some(path => hasEveryTerm(path,terms));
  });
  assert.deepEqual(missing.map(r=>r.query),[]);
});

test('phrases preserve timing and side, and reject invalid queries', () => {
  const matches = (path:string, query:string) => {
    const terms = toSearchTerms(query);
    return terms.length > 0 && hasEveryTerm(toSearchText(path),terms);
  };
  assert(matches('Head > Pain, headache in general > night','night headache'));
  assert(matches('Eye > Pain > left','left eye pain'));
  assert(!matches('Eye > Pain > right','left eye pain'));
  assert(matches('Cough > 3 a.m.','cough 3am'));
  assert(markTerms('Headache',toSearchTerms('head pain'))[0].isMatch);
  for (const query of ['no fever','without cough','cough '.repeat(13)]) {
    assert(parseSymptoms(query).problem,query);
    assert.deepEqual(toSearchTerms(query),[]);
  }
});

test('English synonyms return identical reference IDs', () => {
  const kent: KentBook = JSON.parse(fs.readFileSync(KENT_JSON,'utf8'));
  const paths: string[] = [];
  for (const row of kent.rubrics) {
    paths.push((row.parent === null ? toSearchText(row.chapter) : paths[row.parent]) + toSearchText(row.text));
  }
  function search(query: string) {
    const terms = toSearchTerms(query);
    const ids: number[] = [];
    for (let i=0;i<paths.length;i++) {
      if (!terms.length || !hasEveryTerm(paths[i],terms)) continue;
      const parent = kent.rubrics[i].parent;
      if (parent === null || !hasEveryTerm(paths[parent],terms)) ids.push(i+1);
    }
    return ids;
  }
  for (const [term, synonym] of [['headache','head pain'],['fever','pyrexia'],['cough','coughing']]) {
    const ids = search(term);
    assert(ids.length > 0);
    assert.deepEqual(search(synonym),ids);
  }
});
