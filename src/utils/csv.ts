/** Saves text as a CSV file. A Blob has no size limit, unlike a data: link. */
export function downloadCsv(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // The download has to begin before the address stops working.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
