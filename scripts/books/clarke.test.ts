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
    assert.equal(match.remedy.code,'clarke-v1-'+item.clarkePage);
  }
});

test('a registry name or alias suppresses an index-only duplicate', () => {
  const result = withClarkeIndex([{...abies,aliases:['ANGOPHORA'],commonName:'Aqua Marina'}]);
  assert(!result.some(m => ['Angophora','Aqua Marina'].includes(m.name)));
});
