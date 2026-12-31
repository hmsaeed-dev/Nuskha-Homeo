import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedDistance } from '../../src/utils/boundedDistance';
import { createMedicineSearch } from '../../src/utils/medicineSearch';
import type { Medicine } from '../../src/types/medicines';

function entry(name: string, abbreviation: string, aliases: string[] = []): Medicine {
  return { name, code:name, abbreviation, aliases, source:'boericke', commonName:null, symptomCount:0 };
}

test('distance handles empty inputs, thresholds and edits', () => {
  assert.equal(boundedDistance('','abc',1),2);
  assert.equal(boundedDistance('abcd','abcd',0),0);
  assert.equal(boundedDistance('kitten','sitting',3),3);
  assert.equal(boundedDistance('belladona','belladonna',1),1);
  assert.equal(boundedDistance('arnica','arnika',1),1);
});

test('relevance wins over use, duplicate aliases and input order', () => {
  const items = [entry('Beta Salt','Salt'),entry('Salt','S'),entry('Saltwort','Sw'),
    entry('Other','Ot',['Salt','Salt']),entry('Alpha Salt','AS')];
  const usage = new Map([['Other',100]]);
  const run = createMedicineSearch(items,usage);
  const results = run('salt');
  assert.deepEqual(results.map(x => x.score),[100,95,90,80,60]);
  assert.equal(results[2].matched,'Salt');
  assert.deepEqual(run('salt',2),results.slice(0,2));
  assert.deepEqual(createMedicineSearch([...items].reverse(),usage)('salt'),results);
});

test('fuzzy fallback is bounded and only matches full names or aliases', () => {
  const find = createMedicineSearch([entry('Belladonna','Bellan',['Deadly Nightshade']),
    entry('Arnica Montana','Arn',['Arnica']),entry('Æther','Eth')]);
  assert.equal(find('AETHER')[0].medicine.name,'Æther');
  assert.equal(find('  ÁRN.  MONT ')[0].score,70);
  assert.equal(find('arnicamont')[0].score,80);
  assert.equal(find('Arnika')[0].matched,'Arnica');
  assert.equal(find('Arnika')[0].suggested,true);
  assert.equal(find('Beladona')[0].score,45);
  assert.equal(find('belladonna')[0].suggested,false);
  assert.equal(find('belladonnaaa')[0].score,45);
  for (const query of ['','..','arnx','bellax','belladonn2','xrn ica','aaa'.repeat(100)]) {
    assert.deepEqual(find(query),[],query);
  }
  assert.deepEqual(createMedicineSearch([entry('Arnica','Arn'),entry('Arnika Plus','Ap')])('arnika')
    .map(x=>x.medicine.name),['Arnika Plus']);
});
