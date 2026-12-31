import { localCounts } from './localCounts';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import type { BoerickeEntry, KentRubric } from './parse';
import { BOERICKE_JSON, KENT_JSON, REVIEW_JSON } from './paths';
import { getPool } from '../../src/db/pool';
import { searchRemedies } from '../../src/utils/remedySearch';

const seed = 'src/db/migrations/002_remedy_list.sql';
const read = (file: string) => fs.readFileSync(file, 'utf8');
const profiles: BoerickeEntry[] = JSON.parse(read(BOERICKE_JSON));
type Entry = { code: string; name: string; abbreviation: string };
const kent: { remedies: Entry[]; rubrics: KentRubric[] } = JSON.parse(read(KENT_JSON));
const review = JSON.parse(read(REVIEW_JSON));
const inputs = [seed, BOERICKE_JSON, KENT_JSON, REVIEW_JSON].map(file => ({
  file: file.split(/[\\/]/).pop(), bytes: fs.statSync(file).size,
  sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}));

// Read only the literal VALUES lists. Never execute the migration.
function values(table: string, width: number) {
  const block = read(seed).split('INSERT INTO ref.' + table + ' ')[1]
    .split('FROM (VALUES')[1].split(') AS v')[0];
  return block.trim().split(/\r?\n/).map(line => {
    const fields = Array.from(line.matchAll(/N'((?:''|[^'])*)'/g), m => m[1].replaceAll("''", "'"));
    if (fields.length !== width) throw Error('Unexpected seed row in ' + table);
    return fields;
  });
}
const names = values('remedies', 3).map(([code,name,abbreviation]) => ({code,name,abbreviation}));
const aliases = values('remedy_aliases', 2);
const all = [...names, ...kent.remedies];
const codes = new Set(all.map(x => x.code));
const byCode = new Map(profiles.map(p => [p.code,p]));
const directory = names.map(x => ({
  ...x, timesPrescribed: 0, aliases: [...aliases.filter(a => a[0] === x.code).map(a => a[1]),
    byCode.get(x.code)?.commonName || ''].filter(Boolean)
}));
function tally(items: string[]) {
  const counts: Record<string,number> = Object.create(null);
  for (const key of items) counts[key] = (counts[key] || 0) + 1;
  return counts;
}
const repeated = (items: string[]) => Object.keys(tally(items)).filter(key => items.indexOf(key) !== items.lastIndexOf(key));
const chapters = tally(kent.rubrics.map(r => r.chapter));
const sections = tally(profiles.flatMap(p => [...new Set(p.sections.map(s => s.title))]));
const grades: Record<number,number> = {};
const links = new Map([...codes].map(code => [code,0]));
let relationships = 0, pointers = 0;
const errors: string[] = [];
kent.rubrics.forEach((r,i) => {
  const seen = new Set<string>();
  if (r.parent !== null && (!kent.rubrics[r.parent] || r.parent >= i)) errors.push('parent at ' + i);
  for (const target of r.seeAlsoRubrics) {
    pointers++;
    if (!kent.rubrics[target]) errors.push('target at ' + i);
  }
  for (const [code,grade] of r.remedies) {
    relationships++;
    grades[grade] = (grades[grade] || 0) + 1;
    if (!codes.has(code) || seen.has(code) || ![1,2,3].includes(grade)) errors.push(i + '/' + code);
    else links.set(code, links.get(code)! + 1);
    seen.add(code);
  }
});
const issues = {
  errors, duplicateCodes: repeated(all.map(x => x.code)),
  duplicateProfiles: repeated(profiles.map(x => x.code)),
  duplicateNames: repeated(all.map(x => x.name.trim().toLowerCase())),
  missingNames: all.filter(x => !x.name.trim()).map(x => x.code),
  missingProfile: names.filter(x => !byCode.has(x.code)).map(x => x.code),
  unknownProfiles: profiles.filter(p => !codes.has(p.code)).map(p => p.code),
  unknownAliases: aliases.filter(([code]) => !codes.has(code)),
  missingCommon: profiles.filter(p => !p.commonName?.trim()).map(p => p.code),
  missingIntro: profiles.filter(p => !p.introduction.trim()).map(p => p.code),
  noSections: profiles.filter(p => !p.sections.length).map(p => p.code),
  emptyProfiles: profiles.filter(p => !p.introduction.trim() && !p.sections.some(s => s.text.trim())).map(p => p.code),
  blankSections: profiles.filter(p => p.sections.some(s => !s.title.trim() || !s.text.trim())).map(p => p.code),
  unlinked: profiles.filter(p => links.get(p.code) === 0).map(p => p.code)
};
const counts = (obj: Record<string,unknown>) => Object.fromEntries(Object.entries(obj).map(([k,v]) => [k,Object.keys(v as object).length]));
const reviewCounts = counts(review);
const unknownOccurrences = Object.values<{count:number}>(review.unknownAbbreviations).reduce((sum,x) => sum+x.count,0);
const totals = {
  remedies: codes.size, remedy_aliases: aliases.length, rubrics: kent.rubrics.length,
  rubric_remedies: relationships, rubric_links: pointers,
  materia_medica_sections: profiles.reduce((n,p) => n+p.sections.length+Number(!!p.introduction),0)
};
async function database() {
  try {
    const query = Object.keys(totals).map(t => '(SELECT COUNT(*) FROM ref.'+t+') AS '+t).join(',');
    if (process.argv.includes("--local-sql")) return localCounts("SELECT "+query);
    const pool = await getPool();
    try {

      return (await pool.request().query<Record<string,number>>('SELECT '+query)).recordset[0];
    } finally { await pool.close(); }
  } catch (e) {
    console.warn('Reference SQL unavailable', (e as {code?:string}).code || 'configuration or connection error');
    return null;
  }
}
const cases = [
  ['Arn','arn'],['Arnica Montana','arn'],['Arnika','arn'],['Nux-v.','nux-v'],
  ['nux v','nux-v'],['nuxvomica','nux-v'],['Nux Vomika','nux-v'],
  ['Beladona','bell'],['Pinus Canadensis','abies-c'],['zzzzzzz','']
];
function benchmark() {
  return cases.map(([query,expected]) => {
    const run = () => searchRemedies(directory,query,60);
    const top = run()[0]?.remedy.code || '';
    const ms = Array.from({length:21}, () => {
      const start = performance.now();
      run();
      return performance.now()-start;
    }).sort((a,b) => a-b);
    return {query,expected,top,pass:top===expected,medianMs:+ms[10].toFixed(3)};
  });
}
async function main() {
  const sql = await database();
  const search = benchmark();
  const summary = {
    profiles:profiles.length, kentEntries:kent.remedies.length, chapters:Object.keys(chapters).length,
    withAliases:new Set(aliases.map(a => a[0])).size,
    linked:[...links.values()].filter(Boolean).length,
    meanLinksPerCode:+(relationships/codes.size).toFixed(2), unknownOccurrences
  };
  const data = {inputs,summary,totals,sql,grades,chapters,sections,links:Object.fromEntries(links),
    issues,reviewCounts,search};
  fs.writeFileSync('reference-data/dataset-audit.json', JSON.stringify(data,null,2)+'\n');
  const rows = (obj: Record<string,number>) => Object.entries(obj).map(([k,v]) => '| '+k+' | '+v+' |').join('\n');
  const table = (title:string,obj:Record<string,number>) => ['## '+title,'','| Metric | Count |','|---|---:|',rows(obj),''];
  const report = [
    '# Medicines dataset audit','',
    'Run `npm run books:audit` from Nuskha App. For the default Windows SQL instance over shared memory use `npm run books:audit -- --local-sql`. Local details, hashes and zero-based rubric indexes are in `reference-data/dataset-audit.json`. Keep a copy before regenerating. No clinic records are queried.','',
    '## File inventory and SQL reconciliation','',
    'Counts derive from migration 002 and parsed JSON. SQL checks compare row counts only. A dash means SQL was unavailable.','',
    '| Reference table | Files | Live SQL |','|---|---:|---:|',
    ...Object.entries(totals).map(([k,v]) => '| '+k+' | '+v+' | '+(sql?.[k] ?? '-')+' |'),'',
    ...table('Coverage',summary),...table('Integrity and coverage flags',counts(issues)),
    ...table('Parser review queue',reviewCounts),...table('Historical grades',grades),
    ...table('Rubrics by chapter',chapters),...table('Profiles containing each heading',sections),
    '## Name search baseline','',
    'The Phase 1 baseline uses searchRemedies with common names and aliases. This isolates that function with zero prescription weights and a 60-result limit. Median of 21 warm calls in milliseconds. Excludes UI, book text and SQL. A dash represents no result.','',
    '| Query | Target | Actual first | Median ms |','|---|---|---|---:|',
    ...search.map(x => '| '+x.query+' | '+(x.expected||'-')+' | '+(x.top||'-')+' | '+x.medianMs+' |'),'',
    '## Review order','',
    '1. Investigate count differences, invalid references, repeated codes or empty profiles first. The errors list checks parent order, link targets, grades and repeated or unknown codes per rubric.',
    '2. Verify loose and unknown abbreviations against source pages before changing mappings. Inspect heading mismatches and repeated headings in review.json.',
    '3. Review unresolved See pointers and unlinked profiles. Missing sections, introductions or links can reflect book coverage. Counts alone cannot establish transcription accuracy or completeness.',
    '4. Retest spelling and spacing misses after search changes. The parser normalizes headings, the loader assigns one-based rubric IDs, and the directory currently lists only Boericke entries.',''
  ];
  fs.writeFileSync('docs/DATASET-AUDIT.md',report.join('\n'));
  console.log(summary,counts(issues),totals,sql);
}
main().catch(e => {console.error(e);process.exitCode=1;});
