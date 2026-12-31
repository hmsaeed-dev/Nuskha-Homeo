import { localDirectory } from './localDirectory';
import { createMedicineSearch } from '../../src/utils/medicineSearch';
import { withClarkeIndex, clarkeIndex } from '../../src/utils/clarkeIndex';
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDirectory, referenceAliases, pendingIdentity } from '../../src/utils/medicineDirectory';
import { createMedicineFinder } from '../../src/utils/materiaMedica';

test('directory preserves source IDs, names and aliases across both books', () => {
  const { directory, profiles, kent, aliases } = localDirectory();
  assert.equal(directory.length,profiles.length+kent.remedies.length);
  assert(directory.filter(m => m.source === 'kent').every(m => m.symptomCount > 0));
  const library = withClarkeIndex(directory);
  assert.equal(library.length,directory.length+clarkeIndex.length);
  const findName = createMedicineSearch(library);
  for (const [code,extras] of Object.entries(referenceAliases)) {
    for (const alias of extras) {
      assert(findName(alias,60).some(m => m.medicine.code === code),alias);
    }
  }
  for (const item of library.filter(m => m.source === 'clarke')) {
    for (const query of [item.name,item.abbreviation,...item.aliases]) {
      assert(findName(query,60).some(m => m.medicine.code === item.code),query);
    }
  }
  const find = createMedicineFinder(directory.filter(m => m.source === 'boericke'));
  assert.equal(find('Merc'),'merc');
  assert.equal(findName('Mercurius Vivus')[0].medicine.code,'kent-merc');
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
