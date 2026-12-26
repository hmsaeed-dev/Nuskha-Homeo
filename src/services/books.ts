import { getPool, sql } from '@/db/pool';
import { toSearchText } from '@/utils/bookSearch';
import { Symptom } from '@/types/medicines';

/**
 * Boericke and Kent, read from the database once and then kept in memory. The
 * books never change while Nuskha is open, and searching tens of thousands of
 * lines here takes a few milliseconds without holding up patient records.
 *
 * Only a search waits for a whole book. Opening a page uses the copy here if it
 * is ready, and otherwise reads just that page (see medicine.service.ts).
 */

export interface MedicineSection {
  code: string;
  title: string;
  /** `**…**` marks words the book emphasises. */
  body: string;
  searchText: string;
}

export interface KentBook {
  chapters: string[];
  byId: Map<number, Symptom>;
  /** In book order. The widest symptoms of a chapter are under its name. */
  under: Map<number | string, Symptom[]>;
  searchTexts: Map<number, string>;
  /** Kent's "See …" notes that lead to a certain symptom. */
  links: Map<number, number[]>;
}

interface RubricRow {
  id: number;
  parent_id: number | null;
  chapter: string;
  name: string;
  see_also: string | null;
  page: number;
  medicine_count: number | null;
}

const kept = globalThis as unknown as {
  __nuskhaBoericke?: Promise<Map<string, MedicineSection[]>>;
  __nuskhaKent?: Promise<KentBook>;
  /** Set once the whole book has been read. */
  __nuskhaBoerickeReady?: Map<string, MedicineSection[]>;
  __nuskhaKentReady?: KentBook;
  /** What has been read of Kent so far. */
  __nuskhaKentRows?: RubricRow[];
};

const add = <K, V>(groups: Map<K, V[]>, key: K, value: V): void => {
  const group = groups.get(key);
  if (group) group.push(value);
  else groups.set(key, [value]);
};

const READ_ATTEMPTS = 3;

/**
 * Repeats a read that SQL Server was too slow to answer. When Windows is short
 * of memory it moves SQL Server's out to disk; the first read brings it back, so
 * the next one is usually quick. Only for reading: a write must not be repeated.
 */
export async function readPatiently<T>(read: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read();
    } catch (err) {
      if (attempt === READ_ATTEMPTS || (err as { code?: string }).code !== 'ETIMEOUT') throw err;
    }
  }
}

// Small enough for a SQL Server that has little memory left to work with.
const REMEDIES_PER_READ = 100;
const RUBRICS_PER_READ = 1000;

async function readBoericke(): Promise<Map<string, MedicineSection[]>> {
  const sections = new Map<string, MedicineSection[]>();
  const { recordset: range } = await readPatiently(async () =>
    (await getPool())
      .request()
      .query<{ last: number | null }>('SELECT MAX(remedy_id) AS last FROM ref.materia_medica_sections')
  );
  const last = range[0].last ?? 0;
  for (let after = 0; after < last; after += REMEDIES_PER_READ) {
    const { recordset } = await readPatiently(async () =>
      (await getPool())
        .request()
        .input('after', sql.Int, after)
        .input('upTo', sql.Int, after + REMEDIES_PER_READ)
        .query<{ code: string; title: string; body: string }>(`
          SELECT r.code, m.title, m.body
          FROM ref.materia_medica_sections m
          INNER JOIN ref.remedies r ON r.id = m.remedy_id
          WHERE m.remedy_id > @after AND m.remedy_id <= @upTo
          ORDER BY m.remedy_id, m.sort_order
        `)
    );
    for (const row of recordset) {
      add(sections, row.code, { ...row, searchText: toSearchText(row.body) });
    }
  }
  return sections;
}

async function readKent(): Promise<KentBook> {
  const linked = await readPatiently(async () =>
    (await getPool()).request().query<{ rubric_id: number; linked_rubric_id: number }>(
      'SELECT rubric_id, linked_rubric_id FROM ref.rubric_links ORDER BY rubric_id, linked_rubric_id'
    )
  );
  // When SQL Server stops answering part-way, the next attempt goes on from there.
  const rubrics = (kept.__nuskhaKentRows ??= []);
  for (let isMore = true; isMore; ) {
    const { recordset } = await readPatiently(async () =>
      (await getPool())
        .request()
        .input('count', sql.Int, RUBRICS_PER_READ)
        .input('after', sql.Int, rubrics.at(-1)?.id ?? 0).query<RubricRow>(`
          SELECT TOP (@count) id, parent_id, chapter, name, see_also, page, medicine_count
          FROM ref.rubrics
          WHERE id > @after
          ORDER BY id
        `)
    );
    rubrics.push(...recordset);
    isMore = recordset.length === RUBRICS_PER_READ;
  }
  kept.__nuskhaKentRows = undefined;

  const byId = new Map<number, Symptom>();
  const under: KentBook['under'] = new Map();
  const searchTexts = new Map<number, string>();
  // Ordered by id, so a wider symptom always comes before its narrower ones.
  for (const row of rubrics) {
    const parent = row.parent_id === null ? null : byId.get(row.parent_id)!;
    if (parent) parent.hasChildren = true;
    const symptom: Symptom = {
      id: row.id,
      parentId: row.parent_id,
      chapter: row.chapter,
      name: row.name,
      path: `${parent ? parent.path : row.chapter} › ${row.name}`,
      seeAlso: row.see_also,
      page: row.page,
      medicineCount: row.medicine_count,
      hasChildren: false,
    };
    byId.set(row.id, symptom);
    add(under, row.parent_id ?? row.chapter, symptom);
    searchTexts.set(row.id, toSearchText(symptom.path));
  }

  const links = new Map<number, number[]>();
  for (const row of linked.recordset) add(links, row.rubric_id, row.linked_rubric_id);

  return {
    chapters: [...under.keys()].filter((key) => typeof key === 'string'),
    byId,
    under,
    searchTexts,
    links,
  };
}

/** Each medicine's sections in book order, by medicine code. */
export function getBoericke(): Promise<Map<string, MedicineSection[]>> {
  kept.__nuskhaBoericke ??= readBoericke().then(
    (book) => (kept.__nuskhaBoerickeReady = book),
    (err) => {
      kept.__nuskhaBoericke = undefined; // Read it again the next time it is needed.
      throw err;
    }
  );
  return kept.__nuskhaBoericke;
}

export function getKent(): Promise<KentBook> {
  kept.__nuskhaKent ??= readKent().then(
    (book) => (kept.__nuskhaKentReady = book),
    (err) => {
      kept.__nuskhaKent = undefined;
      throw err;
    }
  );
  return kept.__nuskhaKent;
}

/** Boericke if all of it is in memory. If not, makes sure it is on its way. */
export function getBoerickeIfReady(): Map<string, MedicineSection[]> | undefined {
  if (!kept.__nuskhaBoerickeReady) prepareBooks();
  return kept.__nuskhaBoerickeReady;
}

/** Kent if all of it is in memory. If not, makes sure it is on its way. */
export function getKentIfReady(): KentBook | undefined {
  if (!kept.__nuskhaKentReady) prepareBooks();
  return kept.__nuskhaKentReady;
}

/** Starts reading both books, one after the other, so searching them is quick. */
export function prepareBooks(): void {
  // A failure is not reported here: whatever needs a book next reads it again.
  getBoericke().then(getKent).catch(() => {});
}
