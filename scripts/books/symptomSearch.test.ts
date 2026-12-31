import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSearchText, hasEveryTerm, toSearchTerms, markTerms } from '../../src/utils/bookSearch';
import { translateSymptoms } from '../../src/utils/translateSymptoms';
import vocabulary from '../../src/utils/symptomVocabulary.json';
import { KENT_JSON } from './paths';
import type { KentBook } from './validation';

test('every phrase resolves to its English query in all three scripts', () => {
  for (const row of vocabulary) {
    for (const label of [row.query,...row.english,...row.roman,...row.urdu]) {
      assert.deepEqual(translateSymptoms(label).words,row.query.split(' '),label);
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

test('phrases preserve timing, side, direction and Urdu keyboard forms', () => {
  const matches = (path:string, query:string) => {
    const terms = toSearchTerms(query);
    return terms.length > 0 && hasEveryTerm(toSearchText(path),terms);
  };
  assert(matches('Head > Pain, headache in general > night','رات کو سَر دَرد'));
  assert(!matches('Head > Pain, headache in general > morning','raat ko sar dard'));
  assert(matches('Eye > Pain > left','بائیں آنکھ میں درد'));
  assert(!matches('Eye > Pain > right','بائیں آنکھ میں درد'));
  assert(matches('Cough > Night','كھانسی night'));
  assert(matches('Cough > 3 a.m.','کھانسی ۳am'));
  assert(matches('Headache > motion agg.','sar dard harkat se zyada'));
  assert(!matches('Headache > motion agg.','sar dard harkat se aram'));
  assert(matches('Sleep > Sleeplessness','neend nahi aati'));
  assert(matches('Respiration > Difficult','سانس پھولنا'));
  assert(markTerms('Headache',toSearchTerms('سر درد'))[0].isMatch);
  for (const query of ['no fever','بخار نہیں','khansi nahi','cough نامعلوم','cough '.repeat(13)]) {
    assert(translateSymptoms(query).problem,query);
    assert.deepEqual(toSearchTerms(query),[]);
  }
});

test('common English, Urdu and Roman Urdu phrases return identical reference IDs', () => {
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
  for (const [english,roman,urdu] of [
    ['headache','sar dard','سر درد'],
    ['cough','khansi','کھانسی'],
    ['fever','bukhar','بخار'],
    ['insomnia','neend na ana','نیند نہ آنا'],
    ['joint pain','joron ka dard','جوڑوں کا درد'],
    ['abdominal pain','pait mein dard','پیٹ میں درد'],
    ['night cough','raat ko khansi','رات کو کھانسی'],
    ['left eye pain','baen aankh mein dard','بائیں آنکھ میں درد'],
    ['shortness of breath','saans phoolna','سانس پھولنا']
  ]) {
    const ids = search(english);
    assert(ids.length,english);
    assert.deepEqual(search(roman),ids,roman);
    assert.deepEqual(search(urdu),ids,urdu);
  }
});
