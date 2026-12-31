import fs from 'node:fs';
import path from 'node:path';
import { BOERICKE_JSON, KENT_JSON, REVIEW_JSON, BOOKS_DIR } from './paths';
import { validateBooks, type KentBook } from './validation';
import type { BoerickeEntry } from './parse';

const read = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));
const profiles: BoerickeEntry[] = read(BOERICKE_JSON);
const kent: KentBook = read(KENT_JSON);
const review = read(REVIEW_JSON);
const errors = validateBooks(profiles, kent);
const linked = new Set(kent.rubrics.flatMap(r => r.remedies.map(([code]) => code)));
const unlinked = profiles.filter(p => !linked.has(p.code)).map(p => p.code);
const artifacts = new Set<string>();
const duplicateParagraphs = new Set<string>();
const inspectText = (text: string, id: string) => {
  if (/\ufffd|<\/?[a-z]+>|&\w+;|[\u0000-\u0008]/i.test(text)) artifacts.add(id);
};
for (const p of profiles) {
  const seen = new Set<string>();
  for (const text of [p.introduction, ...p.sections.map(s => s.text)]) {
    inspectText(text,p.code);
    for (const paragraph of text.split(/\n+/).map(s => s.trim())) {
      if (paragraph.length > 40 && seen.has(paragraph)) duplicateParagraphs.add(p.code);
      seen.add(paragraph);
    }
  }
}
kent.rubrics.forEach((r,i) => inspectText(r.text,'rubric '+i));
const warnings = {unlinked, possibleArtifacts:[...artifacts], duplicateParagraphs:[...duplicateParagraphs],
  ...review};
const report = {errors,warnings};
fs.writeFileSync(path.join(BOOKS_DIR,'validation.json'), JSON.stringify(report,null,2));
console.log('Structural errors', errors.length, errors.slice(0,10));
console.table(Object.entries(warnings).map(([check,items]) => ({check,count:Object.keys(items as object).length})));
if (errors.length) process.exitCode = 1;
