import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pendingIdentity } from '../../src/utils/medicineDirectory';
import { localDirectory } from './localDirectory';
import { RAW_DIR } from './paths';

// Candidate pairings for inspection only. Nothing here feeds the importer.
const pairs: Record<string,string> = {
  'ant-s':'ant-saur', 'ars-s-r':'ars-s-f', 'aur-m':'aur-m-n',
  'nat-a':'nat-ar', 'sang-n':'sangin-n'
};
const reasons: Record<string,string> = {
  'ant-s':'Abbreviated middle word',
  'ars-s-r':'Separate Kent codes',
  'aur-m':'Separate Kent codes',
  camph:'Added qualifier', gran:'Added qualifier', hura:'Spelling',
  lyss:'Shared parenthetical label', manc:'Added parenthetical label',
  meli:'Different second word', merc:'Different second word',
  'nat-a':'Different endings', 'nit-m-ac':'Hyphenated alias in Boericke',
  'pin-s':'Spelling', podo:'Added qualifier on alias',
  puls:'Different full headings', 'sal-n':'Different endings',
  'sang-n':'Similar alias with different ending', squil:'Different second word',
  still:'Spelling', thea:'Different second word'
};

const read = (file:string) => fs.readFileSync(path.join(RAW_DIR,file),'latin1');
const normalize = (s:string) => s.replace(/\s+/g,' ').trim().toLowerCase();
const kentIndex = new Map(Array.from(read('kent/kentreme.htm')
  .matchAll(/^\s*([a-z-]+)\.?-{4,}\s*([^<\r\n]+)/gim),
  ([,code,label])=>[normalize(code),normalize(label).replace(/\.$/,'')]));
const boericke = new Map(Array.from(read('boericke/remedies.htm')
  .matchAll(/>([a-z-]+)<\/a>\s*-+&gt;\s*([^<]+)/gi),
  ([,code,label])=>[normalize(code),normalize(label)]));
const {directory,kent} = localDirectory();
const pending = directory.filter(pendingIdentity);
assert.deepEqual(pending.map(m=>m.code.replace(/^kent-/,'')).sort(),Object.keys(reasons).sort());
const rows = pending.map(m=>{
  const short = m.code.replace(/^kent-/,'');
  const other = pairs[short] ?? short;
  const profile = directory.find(b=>b.code===other && b.source==='boericke');
  assert(profile,other);
  assert.equal(kentIndex.get(short),normalize(m.name),short);
  const heading = boericke.get(other);
  assert(heading?.includes(normalize(profile.name)),other);
  if (reasons[short]==='Separate Kent codes') {
    assert.equal(kentIndex.get(other),normalize(profile.name));
  }
  const shared = kent.rubrics.filter(r=>r.remedies.some(([c])=>c===m.code) &&
    r.remedies.some(([c])=>c===other)).length;
  return {code:m.code,label: kentIndex.get(short),other,heading,links:m.symptomCount,shared,reason:reasons[short]};
}).sort((a,b)=>b.links-a.links);
const table = rows.map(r=> '| '+[r.code,r.label,r.other,r.heading,r.links,r.shared,r.reason].join(' | ')+' |').join('\n');
const total = rows.reduce((n,r)=>n+r.links,0);
const overlap = rows.reduce((n,r)=>n+r.shared,0);
const report = `# Kent identity review

Compared the saved Kent abbreviation list (kent/kentreme.htm) with the complete
Boericke index headings (boericke/remedies.htm). Labels are lowercased with
spacing normalized. The kent- prefix distinguishes local IDs with a code collision.

**Decision for all ${rows.length} pairs** — retain separate records pending review.
The ${total} links below count Kent associations. Shared counts rubrics listing
both candidate codes. Combining each pair would collapse ${overlap} associations.
These figures describe the parsed candidate and make no claim of equivalence.

| Kent ID | Kent heading | Boericke ID | Boericke heading | Links | Shared | Evidence |
|---|---|---|---|---:|---:|---|
${table}

Prioritize the largest link counts when checking printed editions. Keep explicit
Kent distinctions intact. For possible aliases, record both edition and page
before changing a mapping. Spelling alone does not establish identity.

Run **npx tsx scripts/books/reviewIdentities.ts** to verify this snapshot.
Use **--write** to regenerate after reviewing changes. This command reads local
files only and never imports data.
`;
const file = 'docs/KENT-REVIEW.md';
if (process.argv.includes('--write')) fs.writeFileSync(file,report);
else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'),report);
console.log({pairs:rows.length,total,overlap});
