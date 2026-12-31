'use client';

import { useMemo } from 'react';
import { useReference } from '@/hooks/useReference';
import { useSettled } from '@/hooks/useSettled';
import { Medicine, MedicineTextMatch } from '@/types/medicines';
import { createMedicineSearch, type NameMatch } from '@/utils/medicineSearch';

const MAX_NAMES = 60;
/** Fewer letters than this fit almost every page of the book. */
const MIN_TEXT_LETTERS = 3;

export interface MedicineSearch {
  names: NameMatch[];
  hasMoreNames: boolean;
  /** Found by what Boericke writes, leaving out those found by name. */
  texts: Array<MedicineTextMatch & { medicine: Medicine }>;
  isSearchingText: boolean;
}

export function useMedicineSearch(
  medicines: Medicine[],
  timesPrescribed: ReadonlyMap<string, number>,
  query: string
): MedicineSearch {
  const typed = query.trim();
  const settled = useSettled(typed);
  const isTextSearch = typed.length >= MIN_TEXT_LETTERS && settled.length >= MIN_TEXT_LETTERS;
  const found = useReference<MedicineTextMatch[]>(
    isTextSearch ? `/api/medicines?q=${encodeURIComponent(settled)}` : null
  );

  const findNames = useMemo(
    () => createMedicineSearch(medicines, timesPrescribed),
    [medicines, timesPrescribed]
  );
  // The Latin name matcher would discard the Urdu portion of a mixed query.
  const results = useMemo(
    () => /\p{Script=Arabic}/u.test(typed) ? [] : findNames(typed, MAX_NAMES + 1),
    [findNames, typed]
  );
  const names = useMemo(() => results.slice(0, MAX_NAMES), [results]);

  const texts = useMemo(() => {
    const byCode = new Map(medicines.map((medicine) => [medicine.code, medicine]));
    const named = new Set(names.map(({ medicine }) => medicine.code));
    if (!isTextSearch || settled !== typed) return [];
    return (found.data ?? []).flatMap((match) => {
      const medicine = byCode.get(match.code);
      return medicine && !named.has(match.code) ? [{ ...match, medicine }] : [];
    });
  }, [medicines, names, found.data, isTextSearch, settled, typed]);

  return {
    names,
    hasMoreNames: results.length > MAX_NAMES,
    texts,
    isSearchingText: typed.length >= MIN_TEXT_LETTERS && (typed !== settled || found.isLoading),
  };
}
