import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { BOERICKE_JSON, KENT_JSON } from './paths';
import { validateBooks, type KentBook } from './validation';

test('parsed books pass validation and preserve reviewed distinctions', () => {
  const profiles = JSON.parse(fs.readFileSync(BOERICKE_JSON, 'utf8'));
  const kent: KentBook = JSON.parse(fs.readFileSync(KENT_JSON, 'utf8'));
  assert.deepEqual(validateBooks(profiles,kent), []);
  assert(kent.remedies.some(r => r.code === 'kent-merc' && r.name === 'Mercurius Vivus'));
  assert(kent.remedies.some(r => r.code === 'ars-s-r'));
  const link = kent.rubrics.find(r => r.chapter === 'Mind' && r.seeAlso === 'Tranquillity');
  assert(link);
  assert.deepEqual(link.seeAlsoRubrics.map(i => kent.rubrics[i].text), ['Tranquility']);

  // Corrupt the in-memory fixture only.
  profiles.push(profiles[0]);
  const first = kent.rubrics[0];
  first.parent = 0;
  first.seeAlsoRubrics = [kent.rubrics.length];
  first.remedies = [['missing-code', 4], ['missing-code', 1]];
  first.text = '';
  const errors = validateBooks(profiles,kent).join('\n');
  for (const issue of ['duplicate profile','invalid parent','invalid cross-reference',
    'unknown code','invalid grade','duplicate code','missing text']) assert(errors.includes(issue), issue);
});
