import vocabulary from './symptomVocabulary.json';

function tokens(text: string): string[] {
  return text.normalize('NFKC').toLowerCase()
    .replace(/\b(\d{1,2})\s*([ap])\.?\s?m\b\.?/g, '$1_$2m')
    .match(/[\p{L}\p{N}_]+/gu) ?? [];
}

const dictionary = new Map<string, string>();
let longest = 1;
for (const row of vocabulary) {
  for (const label of [row.query, ...row.english]) {
    const words = tokens(label);
    const key = words.join(' ');
    const existing = dictionary.get(key);
    if (existing && existing !== row.query) throw Error('Conflicting symptom label: ' + label);
    dictionary.set(key, row.query);
    longest = Math.max(longest, words.length);
  }
}

export type SymptomQuery = { words: string[]; expanded: boolean; problem?: string };

/** Match multi-word synonyms before individual words. */
export function parseSymptoms(text: string): SymptomQuery {
  const input = tokens(text);
  const words: string[] = [];
  let expanded = false;
  const invalid = (problem: string): SymptomQuery => ({ words: [], expanded: false, problem });
  const tooLong = 'Use a shorter symptom phrase. All terms must fit within twelve search words.';
  if (input.length > 48) return invalid(tooLong);
  for (let at = 0; at < input.length;) {
    let count = Math.min(longest, input.length - at);
    for (; count > 0; count--) {
      const phrase = input.slice(at, at + count).join(' ');
      const replacement = dictionary.get(phrase);
      if (replacement) {
        words.push(...replacement.split(' '));
        if (phrase !== replacement) expanded = true;
        break;
      }
    }
    if (!count) {
      const word = input[at];
      if (/^(no|not|without|never)$/.test(word)) {
        return invalid('This negative phrase is not in the dictionary. Try a single symptom.');
      }
      if (!/^[a-z0-9]+$|^\d{1,2}_[ap]m$/.test(word)) {
        return invalid('Unrecognized term “' + word + '”. Try another spelling.');
      }
      words.push(word);
    }
    at += count || 1;
    if (words.length > 12) return invalid(tooLong);
  }
  return { words, expanded };
}
