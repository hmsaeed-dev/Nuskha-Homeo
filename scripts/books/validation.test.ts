import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { BOERICKE_JSON, KENT_JSON } from './paths';
import { requireCompatibleNames, rubricPaths, validateBooks, type KentBook } from './validation';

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

test('a repeated Kent import accepts new and unchanged codes but blocks reassignment', () => {
  const incoming = [{code:'abc',name:'Example',abbreviation:'Abc.'}];
  requireCompatibleNames(incoming, []);
  requireCompatibleNames(incoming, incoming);
  assert.throws(() => requireCompatibleNames(incoming, [{code:'abc',name:'Other'}]), /abc already belongs/);
});

test('SQL widths include ancestor text and separators, with exact limits accepted', () => {
  const profiles = JSON.parse(fs.readFileSync(BOERICKE_JSON, 'utf8'));
  const {rubrics}: KentBook = JSON.parse(fs.readFileSync(KENT_JSON, 'utf8'));
  const kent: KentBook = {remedies:[],rubrics:[400,400,131].map((size,i)=>({
    ...rubrics[0],chapter:'c'.repeat(60),text:'x'.repeat(size),parent:i ? i-1 : null,
    remedies:[],seeAlso:'a'.repeat(400),seeAlsoRubrics:[]
  }))};
  profiles[0].commonName = 'a'.repeat(400);
  profiles[0].sections = [{title:'t'.repeat(80),text:'Example'}];
  assert.equal(rubricPaths(kent.rubrics)[2].length,1000);
  assert.deepEqual(validateBooks(profiles,kent),[]);
  profiles[0].commonName += 'a';
  profiles[0].sections[0].title += 't';
  kent.rubrics[2].text += 'x';
  assert.deepEqual(validateBooks(profiles,kent).filter(e=>e.includes('path exceeds')),['Rubric 2: path exceeds 1000']);
  kent.rubrics[0].chapter += 'c';
  kent.rubrics[0].text += 'x';
  kent.rubrics[0].seeAlso += 'a';
  kent.rubrics[0].page = 1.5;
  const errors = validateBooks(profiles,kent).join('\n');
  for (const issue of ['Common name exceeds','Section title exceeds','chapter exceeds',
    'text exceeds','cross-reference exceeds','invalid page']) assert(errors.includes(issue),issue);
});
