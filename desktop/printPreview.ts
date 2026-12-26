import { BrowserWindow, dialog, ipcMain } from 'electron';
import type { IpcMainInvokeEvent, WebContents } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Electron has no print preview: window.print() opens the plain Windows dialog,
 * which says "This app doesn't support print preview". This window replaces it.
 */

const PAPER_SIZES = ['A4', 'A5', 'Letter'] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

export interface PrintChoice {
  paper: PaperSize;
  /** Empty for the computer's default printer. */
  printer: string;
  copies: number;
}

export type PrintOutcome = { ok: boolean; error?: string };

interface OpenPreview {
  window: BrowserWindow;
  /** The page being printed. */
  source: WebContents;
  title: string;
  closed: Promise<void>;
}

let preview: OpenPreview | null = null;

function toPaperSize(value: unknown): PaperSize {
  return PAPER_SIZES.find((size) => size === value) ?? 'A4';
}

function toFileName(title: string): string {
  return `${title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() || 'Nuskha'}.pdf`;
}

function renderPdf(source: WebContents, paper: PaperSize): Promise<Buffer> {
  return source.printToPDF({ pageSize: paper, printBackground: true });
}

/** Resolves when the preview is closed, printed or not. */
function openPreview(parent: BrowserWindow, title: string): Promise<void> {
  if (preview) {
    preview.window.focus();
    return preview.closed;
  }

  const window = new BrowserWindow({
    parent,
    // The page being printed must not change while its preview is open.
    modal: true,
    width: 980,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: 'Print',
    backgroundColor: '#f3f7f4',
    webPreferences: {
      preload: path.join(__dirname, 'printPreviewPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      plugins: true, // Chromium's PDF viewer
    },
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.once('ready-to-show', () => window.show());

  const closed = new Promise<void>((resolve) => {
    window.once('closed', () => {
      preview = null;
      if (!parent.isDestroyed()) parent.focus();
      resolve();
    });
  });
  preview = { window, source: parent.webContents, title, closed };

  return window
    .loadFile(path.join(__dirname, '..', 'print-preview.html'))
    .then(() => closed)
    .catch((error) => {
      if (!window.isDestroyed()) window.destroy();
      throw error;
    });
}

/** Only the preview window itself may use the preview's commands. */
function requirePreview(event: IpcMainInvokeEvent): OpenPreview {
  if (!preview || event.sender !== preview.window.webContents) {
    throw new Error('No print preview is open.');
  }
  return preview;
}

export function registerPrintPreview(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('nuskha:print-preview', async (event, title: unknown) => {
    const parent = getMainWindow();
    if (!parent || event.sender !== parent.webContents) {
      throw new Error('Only the main window can print.');
    }
    await openPreview(parent, String(title));
  });

  ipcMain.handle('nuskha-print:printers', async (event) => {
    const printers = await requirePreview(event).source.getPrintersAsync();
    return printers.map(({ name, displayName }) => ({ name, label: displayName || name }));
  });

  ipcMain.handle('nuskha-print:render', (event, paper: unknown) =>
    renderPdf(requirePreview(event).source, toPaperSize(paper))
  );

  ipcMain.handle(
    'nuskha-print:print',
    (event, { paper, printer, copies }: PrintChoice): Promise<PrintOutcome> => {
      const { source, window } = requirePreview(event);
      return new Promise((resolve) => {
        source.print(
          {
            silent: true,
            printBackground: true,
            pageSize: toPaperSize(paper),
            copies: Math.min(99, Math.max(1, Math.trunc(Number(copies)) || 1)),
            ...(printer ? { deviceName: String(printer) } : {}),
          },
          (ok, reason) => {
            resolve(ok ? { ok } : { ok, error: reason });
            // After the answer has been sent.
            if (ok) setImmediate(() => !window.isDestroyed() && window.close());
          }
        );
      });
    }
  );

  ipcMain.handle('nuskha-print:save', async (event, paper: unknown): Promise<PrintOutcome> => {
    const { source, window, title } = requirePreview(event);
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: 'Save as PDF',
      defaultPath: toFileName(title),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { ok: false };
    try {
      await fs.writeFile(filePath, await renderPdf(source, toPaperSize(paper)));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}
