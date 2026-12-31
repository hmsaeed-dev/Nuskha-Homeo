import { makeScreen } from './clarkeScreen';
import test from 'node:test';
import assert from 'node:assert/strict';
import { clarkeIndex, withClarkeIndex } from '../../src/utils/clarkeIndex';
import { searchRemedies } from '../../src/utils/remedySearch';

const abies = {
  name:'Abies Canadensis', code:'abies-c', abbreviation:'Abies-c', aliases:[],
  source:'boericke' as const, commonName:null, symptomCount:10
};

test('Clarke citations preserve the original profile, IDs and counts', () => {
  const result = withClarkeIndex([abies]);
  assert.deepEqual(result.find(m => m.code === abies.code),{...abies,clarkePage:1});
  assert.deepEqual(withClarkeIndex(result),result);
  assert.equal(new Set(result.map(m => m.code)).size,clarkeIndex.length+1);
  for (const item of clarkeIndex) {
    const match = searchRemedies(result.map(m => ({...m,timesPrescribed:0})),item.name)[0];
    assert.equal(match.remedy.name,item.name);
  }
});

test('a registry name or alias suppresses an index-only duplicate', () => {
  const result = withClarkeIndex([{...abies,aliases:['AMMONIUM ACETICUM'],commonName:'Aqua Marina'}]);
  assert(!result.some(m => ['Ammonium Aceticum','Aqua Marina'].includes(m.name)));
});

test('screen flags transpositions, alternate spellings and partial names without merging', () => {
  const labels = new Map(['lappa arctium','aconitum lycotonum','lac vaccinum defloratum',
    'gentiana quinqueflora'].map(name => [name,new Set([name])]));
  const screen = makeScreen(labels);
  assert.equal(screen('arctium lappa')[0].reason,'word order');
  assert.equal(screen('aconitum lycoctonum')[0].reason,'similar spelling');
  assert.equal(screen('lac vaccinum')[0].reason,'partial name');
  assert.equal(screen('gentiana quinque flora')[0].reason,'spacing');
  assert.deepEqual(screen('ammonium aceticum'),[]);
  assert.equal(labels.size,4);
});

test('print pages may be shared and unverified pages stay absent', () => {
  const rows = withClarkeIndex([]);
  assert(rows.filter(m => m.clarkePage === 291).length >= 2);
  assert.equal(rows.find(m => m.name === 'Iris Germanica')?.clarkePage,undefined);
  assert(rows.some(m => m.name === 'Iris Germanica'));
  assert(!rows.some(m => ['Aconitum Lycoctonum','Angophora'].includes(m.name)));
  assert.equal(rows.find(m => m.name === 'Aqua Marina')?.code,'clarke-v1-150');
});
