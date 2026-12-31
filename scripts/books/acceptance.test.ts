import test from 'node:test';
import assert from 'node:assert/strict';
import { localDirectory } from './localDirectory';
import { withClarkeIndex } from '../../src/utils/clarkeIndex';
import { createMedicineSearch } from '../../src/utils/medicineSearch';

const {directory, aliases} = localDirectory();
const find = createMedicineSearch(withClarkeIndex(directory));
const sample = directory.filter(m => /^[A-Za-z]{7,}$/.test(m.name)).slice(0,30);

test('30 names, abbreviations and single insertion errors', () => {
  assert.equal(sample.length,30);
  for (const m of sample) {
    for (const query of [m.name,m.abbreviation]) {
      assert.equal(find(query)[0]?.medicine.code,m.code,query);
    }
    const typo = m.name.slice(0,2)+'z'+m.name.slice(2);
    const best = find(typo)[0];
    assert.equal(best?.medicine.code,m.code,typo);
    assert(best.suggested,typo);
  }
});

test('30 seeded aliases retrieve their linked entry', () => {
  assert(aliases.length >= 30);
  for (const {alias,code} of aliases.slice(0,30)) {
    assert(find(alias).some(hit => !hit.suggested && hit.medicine.code === code),alias);
  }
});

test('20 unknown names return no suggestions', () => {
  for (const m of sample.slice(0,20)) assert.deepEqual(find('zzqx'+m.name),[]);
});
