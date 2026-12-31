import { getPool } from '@/db/pool';
import { readPatiently } from '@/db/readPatiently';
import type { BookCounts, ChapterCount, GradeCount } from '@/utils/libraryStatistics';

// Keep chapter counts independent of how many medicines appear under each rubric.
export async function getBookCounts(): Promise<BookCounts> {
  return readPatiently(async () => {
    const pool = await getPool();
    const [chapters, grades, coverage] = await Promise.all([
      pool.request().query<ChapterCount>(`
        SELECT chapter, COUNT(*) AS rubrics FROM ref.rubrics GROUP BY chapter
      `),
      pool.request().query<GradeCount>(`
        SELECT grade, COUNT(*) AS links FROM ref.rubric_remedies GROUP BY grade
      `),
      pool.request().query<Omit<BookCounts, 'chapters' | 'grades'>>(`
        SELECT COUNT(DISTINCT m.remedy_id) AS profiles, COUNT(*) AS sections,
               (SELECT COUNT(*) FROM ref.rubric_links) AS crossReferences
        FROM ref.materia_medica_sections m
        JOIN ref.remedies r ON r.id = m.remedy_id
        JOIN ref.sources s ON s.id = r.source_id AND s.code = N'boericke'
        WHERE NULLIF(LTRIM(RTRIM(m.body)), N'') IS NOT NULL
      `),
    ]);
    return { ...coverage.recordset[0], chapters: [...chapters.recordset], grades: [...grades.recordset] };
  });
}
