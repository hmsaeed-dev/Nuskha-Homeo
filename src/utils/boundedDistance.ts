/** Standard Levenshtein distance, returning limit + 1 once a match is impossible. */
export function boundedDistance(a: string, b: string, limit: number): number {
  const miss = limit + 1;
  if (Math.abs(a.length - b.length) > limit) return miss;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  let next = new Array<number>(row.length);
  for (let i = 1; i <= a.length; i++) {
    let minimum = i;
    next[0] = i;
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
      minimum = Math.min(minimum, next[j]);
    }
    if (minimum > limit) return miss;
    [row, next] = [next, row];
  }
  return Math.min(row[b.length], miss);
}
