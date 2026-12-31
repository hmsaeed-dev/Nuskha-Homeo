import fs from 'node:fs';
import path from 'node:path';
import { localDirectory } from './localDirectory';
import { requireValidBooks } from './validation';
import { BOOKS_DIR } from './paths';
import { withClarkeIndex } from '../../src/utils/clarkeIndex';
import { libraryStatistics } from '../../src/utils/libraryStatistics';

const { directory, profiles, kent } = localDirectory();
requireValidBooks(profiles, kent);
const chapters = new Map<string, number>();
const grades = new Map<number, number>();
let crossReferences = 0;
for (const rubric of kent.rubrics) {
  chapters.set(rubric.chapter, (chapters.get(rubric.chapter) ?? 0) + 1);
  crossReferences += rubric.seeAlsoRubrics.length;
  for (const [, grade] of rubric.remedies) grades.set(grade, (grades.get(grade) ?? 0) + 1);
}
const sectionCounts = profiles.map(p =>
  [p.introduction, ...p.sections.map(s => s.text)].filter(text => text.trim()).length
);
const stats = libraryStatistics(withClarkeIndex(directory), {
  profiles: sectionCounts.filter(Boolean).length,
  sections: sectionCounts.reduce((sum, count) => sum + count, 0),
  chapters: Array.from(chapters, ([chapter, rubrics]) => ({ chapter, rubrics })),
  grades: Array.from(grades, ([grade, links]) => ({ grade, links })),
  crossReferences,
});
if (!stats.consistent) throw Error('Directory and rubric link totals differ');
const baseline = path.join('backups', 'books-phase1', 'dataset-audit.json');
const before = fs.existsSync(baseline) ? JSON.parse(fs.readFileSync(baseline, 'utf8')).totals : null;
const comparison = before ? [
  ['Registry codes excluding Clarke', before.remedies, directory.length],
  ['Boericke sections', before.materia_medica_sections, stats.sections],
  ['Symptom rubrics', before.rubrics, stats.rubrics],
  ['Medicine links', before.rubric_remedies, stats.links],
  ['Cross-references', before.rubric_links, stats.crossReferences],
].map(([metric, original, current]) => ({ metric, original, current, change: current - original })) : null;

const file = path.join(BOOKS_DIR, 'dataset-statistics.json');
fs.writeFileSync(file, JSON.stringify({ source: 'Parsed files and bundled index', stats, comparison }, null, 2) + '\n');
console.log('Parsed files and bundled index', file);
console.table({ entries: stats.entries, chapters: stats.chapters.length, profiles: stats.profiles,
  rubrics: stats.rubrics, links: stats.links, pending: stats.pending, aliases: stats.aliases });
if (comparison) console.table(comparison);
