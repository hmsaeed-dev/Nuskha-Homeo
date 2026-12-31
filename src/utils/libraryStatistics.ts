import type { Medicine } from '../types/medicines';
import { pendingIdentity } from './medicineDirectory';

export type ChapterCount = { chapter: string; rubrics: number };
export type GradeCount = { grade: number; links: number };
export type BookCounts = {
  chapters: ChapterCount[];
  grades: GradeCount[];
  profiles: number;
  sections: number;
  crossReferences: number;
};

/** Directory rows are disjoint by source. Citations can overlap any existing entry. */
export function libraryStatistics(medicines: Medicine[], books: BookCounts) {
  const boericke = medicines.filter(m => m.source === 'boericke');
  const kent = medicines.filter(m => m.source === 'kent');
  const clarke = medicines.filter(m => m.source === 'clarke');
  const chapters = [...books.chapters].sort((a, b) =>
    b.rubrics - a.rubrics || a.chapter.localeCompare(b.chapter, 'en'));
  const grades = [3, 2, 1].map(grade => ({
    grade, links: books.grades.find(row => row.grade === grade)?.links ?? 0,
  }));
  const links = grades.reduce((total, row) => total + row.links, 0);
  const rubrics = chapters.reduce((total, row) => total + row.rubrics, 0);
  const aliases = medicines.reduce((total, m) => total + m.aliases.length, 0);
  return {
    ...books, chapters, grades, links, rubrics, aliases,
    entries: medicines.length,
    boericke: boericke.length,
    kentOnly: kent.length,
    clarkeOnly: clarke.length,
    extraCitations: medicines.filter(m => m.source !== 'clarke' && m.clarkePage).length,
    linked: medicines.filter(m => m.symptomCount > 0).length,
    withAliases: medicines.filter(m => m.aliases.length > 0).length,
    withCommonName: boericke.filter(m => m.commonName?.trim()).length,
    pending: kent.filter(pendingIdentity).length,
    unlinked: boericke.filter(m => !m.symptomCount).length,
    consistent: links === medicines.reduce((sum, m) => sum + m.symptomCount, 0),
  };
}

export type LibraryStatistics = ReturnType<typeof libraryStatistics>;
