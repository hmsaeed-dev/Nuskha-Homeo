import { boundedDistance } from '../../src/utils/boundedDistance';

/** Candidate screening only. A similarity score must never assign a medicine ID. */
export const normalizeLabel = (text: string) => text.trim().toLowerCase()
  .replaceAll('æ','ae').replaceAll('œ','oe').replace(/\s+/g,' ');

function shape(label: string) {
  const words = normalizeLabel(label).split(/[^a-z]+/).filter(Boolean);
  const joined = words.join('');
  return { joined, words, sorted: [...words].sort().join(' '),
    spelling: joined.replace(/ae|oe/g,'e').replace(/ph/g,'f').replace(/y/g,'i') };
}

function near(a: string,b: string) {
  const limit = a.length >= 12 && b.length >= 12 ? 2 : 1;
  return a.length >= 5 && b.length >= 5 && boundedDistance(a,b,limit) <= limit;
}

export function makeScreen(labels: Map<string,Set<string>>) {
  const names = [...labels].map(([name,codes]) => ({name,codes,...shape(name)}));
  return (key:string) => {
    const a = shape(key);
    const flags = [];
    for (const b of names) {
      if (key === b.name) continue;
      const reason =
        a.joined === b.joined ? 'spacing' :
        a.sorted === b.sorted ? 'word order' :
        a.spelling === b.spelling ? 'spelling' :
        (a.words.length===1 && b.words.includes(a.joined)) ||
        (b.words.length===1 && a.words.includes(b.joined)) ? 'short name' :
        a.words.length !== b.words.length &&
          (a.words.every(w => b.words.includes(w)) || b.words.every(w => a.words.includes(w))) ? 'partial name' :
        near(a.joined,b.joined) ? 'similar spelling' : null;
      if (reason) flags.push({reason,label:b.name,codes:[...b.codes]});
    }
    return flags;
  };
}
