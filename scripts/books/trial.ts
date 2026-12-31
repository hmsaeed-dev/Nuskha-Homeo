import assert from 'node:assert/strict';
import fs from 'node:fs';
import { localCounts } from './localCounts';
import { localDirectory } from './localDirectory';
import { requireValidBooks, rubricPaths } from './validation';

const {directory,profiles,kent} = localDirectory();
requireValidBooks(profiles,kent);
const paths = rubricPaths(kent.rubrics);
const sections = profiles.flatMap(p => [
  ...(p.introduction ? [{title:'Introduction',text:p.introduction}] : []),
  ...p.sections
].map((s,i)=>[p.code,i,s.title,s.text]));
const rubrics = kent.rubrics.map((r,i)=>[
  i+1,r.parent === null ? null : r.parent+1,r.chapter,r.text,paths[i],r.seeAlso,r.page,r.remedies.length
]);
const grades = kent.rubrics.flatMap((r,i)=>r.remedies.map(([code,grade])=>[i+1,code,grade]));
const links = kent.rubrics.flatMap((r,i)=>r.seeAlsoRubrics.map(j=>[i+1,j+1]));
const registry = directory.map(({code,name,abbreviation,commonName})=>[code,name,abbreviation,commonName]);

// One session, no permanent writes. Send book text as a parameter, never as SQL.
const result = localCounts(fs.readFileSync('scripts/books/trial.sql','utf8'),
  {registry,sections,rubrics,grades,links});
console.log(result);
assert.deepEqual(result,{
  registry:registry.length,sections:sections.length,rubrics:rubrics.length,
  grades:grades.length,links:links.length,commits:2,rollbacks:1,prescriptions:1
});
