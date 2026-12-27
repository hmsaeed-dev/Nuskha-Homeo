import { contextBridge, ipcRenderer } from 'electron';
import type { PaperSize, PrintChoice, PrintOutcome } from './printPreview';

contextBridge.exposeInMainWorld('printPreview', {
  getPrinters: (): Promise<Array<{ name: string; label: string }>> =>
    ipcRenderer.invoke('nuskha-print:printers'),
  render: (paper: PaperSize): Promise<Uint8Array> => ipcRenderer.invoke('nuskha-print:render', paper),
  print: (choice: PrintChoice): Promise<PrintOutcome> =>
    ipcRenderer.invoke('nuskha-print:print', choice),
  save: (paper: PaperSize): Promise<PrintOutcome> => ipcRenderer.invoke('nuskha-print:save', paper),
});
