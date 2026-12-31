import { performance } from 'node:perf_hooks';
import { withClarkeIndex } from '../../src/utils/clarkeIndex';
import { createMedicineSearch } from '../../src/utils/medicineSearch';
import { searchRemedies } from '../../src/utils/remedySearch';
import { localDirectory } from './localDirectory';

const cases = [
  ['Arn','arn'],['Arnica Montana','arn'],['Arnika','arn'],['Nux-v.','nux-v'],
  ['nux v','nux-v'],['nuxvomica','nux-v'],['Nux Vomika','nux-v'],
  ['Beladona','bell'],['Pinus Canadensis','abies-c'],['zzzzzzz',''],
  ['calc carb','calc'],['nat mur','nat-m'],['rhus tox','rhus-t'],['sulpher','sulph'],
  ['Nux.Vom.','nux-v'],['Leopard’s Bane','arn'],['Belladonna','bell'],
  ['  A R N  ','arn'],['...',''],['AMYL NITRITE','aml-ns']
];

const medicines = withClarkeIndex(localDirectory().directory);
const old = medicines.map(m => ({...m,aliases:m.commonName ? [...m.aliases,m.commonName] : m.aliases,timesPrescribed:0}));
const start = performance.now();
const find = createMedicineSearch(medicines);
console.log('Records',medicines.length,'Build ms',(performance.now()-start).toFixed(2));
function median(run: () => unknown) {
  run();
  const times = Array.from({length:21}, () => {
    const begin = performance.now();
    run();
    return performance.now()-begin;
  });
  return +times.sort((a,b)=>a-b)[10].toFixed(3);
}
const results = cases.map(([query,target]) => {
  const before = () => searchRemedies(old,query,60);
  const after = () => find(query);
  const best = after()[0];
  return {query,target,old:before()[0]?.remedy.code ?? '',top:best?.medicine.code ?? '',
    suggested:best?.suggested ?? false, oldMs:median(before), newMs:median(after)};
});
console.table(results);
const baseline = results.slice(0,10);
console.log('Original cases',baseline.filter(r=>r.old===r.target).length,'to',baseline.filter(r=>r.top===r.target).length);
const medians = results.map(r => r.newMs).sort((a,b) => a-b);
console.log('Queries passed',results.filter(r => r.top === r.target).length,'of',results.length,
  'Slowest warm median (ms)',medians[medians.length-1]);
if (results.some(r=>r.top!==r.target)) process.exitCode=1;
