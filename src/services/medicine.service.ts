import { withClarkeIndex } from '@/utils/clarkeIndex';
import { buildDirectory } from '@/utils/medicineDirectory';
import { getPool, sql } from '@/db/pool';
import { readPatiently } from '@/db/readPatiently';
import { ApiError } from '@/lib/api/response';
import {
  getAddedWords,
  hasEveryTerm,
  hasTerm,
  toExcerpt,
  toSearchTerms,
  toSearchText,
} from '@/utils/bookSearch';
import {
  Medicine,
  MedicineProfile,
  MedicineTextMatch,
  MedicineSymptoms,
  Symptom,
  SymptomDetail,
  SymptomLink,
  SymptomMedicine,
  SymptomSearch,
} from '@/types/medicines';
import {
  getBoericke,
  getBoerickeIfReady,
  getKent,
  getKentIfReady,
  KentBook,
} from './books';

/**
 * Read-only access to the two reference books behind the Medicines tab. Nothing
 * here writes to the database or reads patients, visits or prescriptions.
 */

/** A `Symptom`, from ref.rubrics as `r`. */
const SYMPTOM_COLUMNS = `
  r.id, r.parent_id AS parentId, r.chapter, r.name, r.path, r.see_also AS seeAlso, r.page,
  r.medicine_count AS medicineCount,
  CAST(CASE WHEN EXISTS (SELECT 1 FROM ref.rubrics narrower WHERE narrower.parent_id = r.id)
    THEN 1 ELSE 0 END AS BIT) AS hasChildren`;

export async function listMedicines(): Promise<Medicine[]> {
  const [medicines, aliases] = await readPatiently(async () => {
    const pool = await getPool();
    return Promise.all([
      pool.request().query<Omit<Medicine, 'aliases'>>(`
        SELECT r.code, r.name, r.abbreviation, r.common_name AS commonName,
               s.code AS source, COALESCE(counts.total, 0) AS symptomCount
        FROM ref.remedies r
        INNER JOIN ref.sources s ON s.id = r.source_id AND s.code IN (N'boericke', N'kent')
        LEFT JOIN (
          SELECT remedy_id, COUNT(*) AS total FROM ref.rubric_remedies GROUP BY remedy_id
        ) counts ON counts.remedy_id = r.id
        WHERE s.code = N'boericke' OR counts.total > 0
        ORDER BY r.name
      `),
      pool.request().query<{ code: string; alias: string }>(`
        SELECT r.code, a.alias
        FROM ref.remedy_aliases a
        INNER JOIN ref.remedies r ON r.id = a.remedy_id
        ORDER BY a.id
      `),
    ]);
  }).catch((err) => {
    // 207 and 208: the database has not had the books' tables added yet.
    if (err instanceof sql.RequestError && (err.number === 207 || err.number === 208)) {
      throw new ApiError(503, 'The medicine books are not set up on this computer yet.');
    }
    throw err;
  });
  return withClarkeIndex(buildDirectory(medicines.recordset, aliases.recordset));
}

export async function getMedicineProfile(code: string): Promise<MedicineProfile> {
  const boericke = getBoerickeIfReady();
  if (boericke) {
    const sections = boericke.get(code) ?? [];
    return { code, sections: sections.map(({ title, body }) => ({ title, body })) };
  }
  const { recordset } = await readPatiently(async () =>
    (await getPool()).request().input('code', sql.NVarChar(30), code).query<{
      title: string;
      body: string;
    }>(`
      SELECT m.title, m.body
      FROM ref.remedies r
      INNER JOIN ref.materia_medica_sections m ON m.remedy_id = r.id
      WHERE r.code = @code
      ORDER BY m.sort_order
    `)
  );
  return { code, sections: [...recordset] };
}

const TEXT_MATCH_LIMIT = 40;

/**
 * Finds medicines by what Boericke writes about them. Every word must be in the
 * same section. Words in one sentence count for most, then words he emphasises.
 */
export async function searchMedicineText(query: string): Promise<MedicineTextMatch[]> {
  const terms = toSearchTerms(query);
  if (terms.length === 0) return [];

  const matches: Array<MedicineTextMatch & { score: number }> = [];
  for (const [code, sections] of await getBoericke()) {
    let best: (typeof matches)[number] | null = null;
    for (const section of sections) {
      if (!hasEveryTerm(section.searchText, terms)) continue;
      const emphasised = toSearchText(
        section.body.split('**').filter((_, index) => index % 2 === 1).join(' ')
      );
      const { text, isTogether } = toExcerpt(section.body, terms);
      const score =
        (isTogether ? 2 * terms.length + 1 : 0) +
        2 * terms.filter((term) => hasTerm(emphasised, term)).length;
      if (!best || score > best.score) {
        best = { code, section: section.title, excerpt: text, score };
      }
    }
    if (best) matches.push(best);
  }
  return matches
    .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code))
    .slice(0, TEXT_MATCH_LIMIT)
    .map(({ code, section, excerpt }) => ({ code, section, excerpt }));
}

/** Use all grades for Kent-only records, which have no Boericke text. */
export async function getMedicineSymptoms(code: string, grade: number | null = null): Promise<MedicineSymptoms[]> {
  const kent = getKentIfReady();
  const newRequest = async () => (await getPool()).request()
    .input('code', sql.NVarChar(30), code)
    .input('grade', sql.Int, grade);
  const references = `
    FROM ref.remedies x
    INNER JOIN ref.sources sourceBook ON sourceBook.id = x.source_id
    INNER JOIN ref.rubric_remedies rr ON rr.remedy_id = x.id
      AND (@grade = 0 OR rr.grade = @grade
        OR (@grade IS NULL AND (rr.grade = 3 OR sourceBook.code = N'kent')))`;
  const symptoms = await readPatiently(async (): Promise<Array<SymptomLink & { grade: number }>> => {
    const request = await newRequest();
    if (kent) {
      const { recordset } = await request.query<{ id: number; grade: number }>(
        `SELECT rr.rubric_id AS id, rr.grade ${references} WHERE x.code = @code ORDER BY rr.rubric_id`
      );
      return recordset.map(({ id, grade }) => ({ ...kent.byId.get(id)!, grade }));
    }
    const { recordset } = await request.query<Symptom & { grade: number }>(`
      SELECT ${SYMPTOM_COLUMNS}, rr.grade ${references}
      INNER JOIN ref.rubrics r ON r.id = rr.rubric_id
      WHERE x.code = @code
      ORDER BY r.id
    `);
    return recordset;
  });
  const byChapter = new Map<string, MedicineSymptoms>();
  for (const { id, parentId, chapter, name, path, hasChildren, grade } of symptoms) {
    const group = byChapter.get(chapter) ?? { chapter, symptoms: [] };
    group.symptoms.push({ id, parentId, chapter, name, path, hasChildren, grade });
    byChapter.set(chapter, group);
  }
  return [...byChapter.values()];
}

export async function listChapters(): Promise<string[]> {
  const kent = getKentIfReady();
  if (kent) return kent.chapters;
  const { recordset } = await readPatiently(async () =>
    (await getPool()).request().query<{ chapter: string }>(`
      SELECT chapter FROM ref.rubrics WHERE parent_id IS NULL GROUP BY chapter ORDER BY MIN(id)
    `)
  );
  return recordset.map(({ chapter }) => chapter);
}

/** The widest symptoms of a chapter, or the ones directly under a symptom. */
export async function listSymptoms(
  from: { chapter: string } | { parentId: number }
): Promise<Symptom[]> {
  const kent = getKentIfReady();
  if (kent) return kent.under.get('parentId' in from ? from.parentId : from.chapter) ?? [];
  const { recordset } = await readPatiently(async () => {
    const request = (await getPool()).request();
    const where =
      'parentId' in from
        ? (request.input('parentId', sql.Int, from.parentId), 'r.parent_id = @parentId')
        : (request.input('chapter', sql.NVarChar(60), from.chapter),
          'r.parent_id IS NULL AND r.chapter = @chapter');
    return request.query<Symptom>(
      `SELECT ${SYMPTOM_COLUMNS} FROM ref.rubrics r WHERE ${where} ORDER BY r.id`
    );
  });
  return [...recordset];
}

const SEARCH_LIMIT = 60;

/**
 * Finds symptoms where every typed word starts a word somewhere in the path.
 * Once a symptom matches, the narrower ones under it are left out: they are
 * listed when it is opened, and would otherwise bury everything else.
 */
export async function searchSymptoms(query: string, chapter?: string): Promise<SymptomSearch> {
  const terms = toSearchTerms(query);
  const found: Symptom[] = [];
  const counts = new Map<string, number>();
  if (terms.length > 0) {
    const { byId, searchTexts } = await getKent();
    const isMatch = (id: number) => hasEveryTerm(searchTexts.get(id)!, terms);
    for (const symptom of byId.values()) {
      if (!isMatch(symptom.id)) continue;
      if (symptom.parentId !== null && isMatch(symptom.parentId)) continue;
      counts.set(symptom.chapter, (counts.get(symptom.chapter) ?? 0) + 1);
      if (!chapter || symptom.chapter === chapter) found.push(symptom);
    }
  }
  return {
    symptoms: found
      .sort((a, b) => a.path.length - b.path.length || a.id - b.id)
      .slice(0, SEARCH_LIMIT),
    total: found.length,
    chapters: [...counts].map(([name, count]) => ({ chapter: name, count })),
    addedWords: getAddedWords(terms),
  };
}

function getTrail({ byId }: KentBook, id: number): Symptom[] {
  const trail: Symptom[] = [];
  for (let at = byId.get(id); at; at = at.parentId === null ? undefined : byId.get(at.parentId)) {
    trail.unshift(at);
  }
  return trail;
}

/** The trail and the "See …" links of one symptom, without the rest of Kent. */
async function readPlace(id: number): Promise<Pick<SymptomDetail, 'trail' | 'links'>> {
  const newRequest = async () => (await getPool()).request().input('id', sql.Int, id);
  // A wider symptom always has a lower id than its narrower ones.
  const trail = await readPatiently(async () =>
    (await newRequest()).query<Symptom>(`
      WITH wider AS (
        SELECT id, parent_id FROM ref.rubrics WHERE id = @id
        UNION ALL
        SELECT up.id, up.parent_id FROM ref.rubrics up INNER JOIN wider ON up.id = wider.parent_id
      )
      SELECT ${SYMPTOM_COLUMNS}
      FROM wider INNER JOIN ref.rubrics r ON r.id = wider.id
      ORDER BY r.id
    `)
  );
  const links = await readPatiently(async () =>
    (await newRequest()).query<Symptom>(`
      SELECT ${SYMPTOM_COLUMNS}
      FROM ref.rubric_links l INNER JOIN ref.rubrics r ON r.id = l.linked_rubric_id
      WHERE l.rubric_id = @id
      ORDER BY r.id
    `)
  );
  return { trail: [...trail.recordset], links: [...links.recordset] };
}

export async function getSymptom(id: number): Promise<SymptomDetail> {
  const kent = getKentIfReady();
  const { trail, links } = kent
    ? {
        trail: getTrail(kent, id),
        links: (kent.links.get(id) ?? []).map((linked) => kent.byId.get(linked)!),
      }
    : await readPlace(id);
  if (trail.length === 0) throw new ApiError(404, 'Symptom not found.');

  const medicines = await readPatiently(async () =>
    (await getPool()).request().input('id', sql.Int, id).query<SymptomMedicine>(`
      SELECT r.code, r.name, r.abbreviation, rr.grade,
             CAST(CASE WHEN s.code = N'boericke' THEN 1 ELSE 0 END AS BIT) AS hasProfile
      FROM ref.rubric_remedies rr
      INNER JOIN ref.remedies r ON r.id = rr.remedy_id
      INNER JOIN ref.sources s ON s.id = r.source_id
      WHERE rr.rubric_id = @id
      ORDER BY rr.grade DESC, r.name
    `)
  );
  return { trail, links, medicines: medicines.recordset };
}
