import type { BoerickeEntry, KentRubric } from './parse';
import fs from 'node:fs';

export type KentBook = {
  remedies: { code: string; name: string; abbreviation: string }[];
  rubrics: KentRubric[];
};

export function requireCompatibleNames(
  incoming: KentBook['remedies'], installed: { code: string; name: string }[]
) {
  const names = new Map(installed.map(r => [r.code, r.name]));
  for (const {code, name} of incoming) {
    if (names.has(code) && names.get(code) !== name) {
      throw Error('Kent code ' + code + ' already belongs to ' + names.get(code) + ', received ' + name);
    }
  }
}

export function rubricPaths(rubrics: KentRubric[]) {
  const paths: string[] = [];
  for (const r of rubrics) {
    const prefix = r.parent === null ? r.chapter : paths[r.parent];
    paths.push(prefix + ' › ' + r.text);
  }
  return paths;
}

export function validateBooks(profiles: BoerickeEntry[], kent: KentBook) {
  const errors: string[] = [];
  const seed = fs.readFileSync('src/db/migrations/002_remedy_list.sql', 'utf8');
  const expected = new Map(Array.from(seed.matchAll(/\(N'([^']+)', N'([^']+)', N'[^']+'\)/g),
    m => [m[1], m[2]] as const));
  const codes = new Set(expected.keys());
  const names = new Set([...expected.values()].map(name => name.toLowerCase()));
  if (!expected.size || !kent.rubrics.length) errors.push('Empty registry or repertory');
  const blank = (s: string) => typeof s !== 'string' || !s.trim();
  for (const {code,name,abbreviation} of kent.remedies) {
    if (blank(code) || blank(name) || blank(abbreviation) || code.length > 30 ||
        name.length > 150 || abbreviation.length > 30 || codes.has(code.toLowerCase()) ||
        names.has(name.trim().toLowerCase())) errors.push('Invalid or duplicate Kent entry ' + code);
    if (blank(code) || blank(name)) continue;
    codes.add(code.toLowerCase());
    names.add(name.trim().toLowerCase());
  }
  for (const p of profiles) {
    if (!expected.delete(p.code)) errors.push('Unknown or duplicate profile ' + p.code);
    if (blank(p.introduction) && !p.sections.length) errors.push('Empty profile ' + p.code);
    if (p.commonName && p.commonName.length > 400) errors.push('Common name exceeds 400 in ' + p.code);
    for (const s of p.sections) {
      if (s.title?.length > 80) errors.push('Section title exceeds 80 in ' + p.code);
      if (blank(s.title) || blank(s.text)) errors.push('Empty section in ' + p.code);
    }
  }
  for (const code of expected.keys()) errors.push('Missing profile ' + code);
  const paths = rubricPaths(kent.rubrics);
  kent.rubrics.forEach((r,i) => {
    const fail = (reason: string) => errors.push('Rubric ' + i + ': ' + reason);
    if (blank(r.text) || blank(r.chapter)) fail('missing text or chapter');
    if (r.chapter?.length > 60) fail('chapter exceeds 60');
    if (r.text?.length > 400) fail('text exceeds 400');
    if (paths[i].length > 1000) fail('path exceeds 1000');
    if (r.seeAlso && r.seeAlso.length > 400) fail('cross-reference exceeds 400');
    if (!Number.isInteger(r.page) || r.page < 1 || r.page > 2147483647) fail('invalid page');
    if (r.remedies.length > 32767) fail('medicine count exceeds SMALLINT');
    // Parents must occur earlier for loadBooks to build paths. This also excludes cycles.
    if (r.parent !== null && (!Number.isInteger(r.parent) || r.parent >= i ||
        kent.rubrics[r.parent]?.chapter !== r.chapter)) fail('invalid parent');
    const targets = new Set<number>();
    for (const target of r.seeAlsoRubrics) {
      if (!Number.isInteger(target) || !kent.rubrics[target] || target === i ||
          targets.has(target)) fail('invalid cross-reference');
      targets.add(target);
    }
    const seen = new Set<string>();
    for (const [code,grade] of r.remedies) {
      if (!codes.has(code)) fail('unknown code ' + code);
      if (seen.has(code)) fail('duplicate code ' + code);
      if (![1,2,3].includes(grade)) fail('invalid grade for ' + code);
      seen.add(code);
    }
  });
  return errors;
}

export function requireValidBooks(profiles: BoerickeEntry[], kent: KentBook) {
  const errors = validateBooks(profiles, kent);
  if (errors.length) throw Error(errors.length + ' book errors\n' + errors.slice(0,10).join('\n'));
}
