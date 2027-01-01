'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  detectPinConflicts,
  validateBoardMap,
  computeChipLayout,
  applyMutation,
} = require('./boardMapValidator');
const { renderBoardMapHtml } = require('./boardMapWebview');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

/**
 * Loads the optional chip datasheet catalog (`board.catalog.json`) associated
 * with a `board.map.json` file.
 *
 * Resolution order:
 * 1. Explicit relative path specified in `mapObj.catalog` (resolved from `mapFilePath`'s directory).
 * 2. Sibling `board.catalog.json` in the same directory as `mapFilePath`.
 *
 * Missing or malformed catalog files never throw — the function returns `null`
 * so the Visual Pin-Mux Editor falls back gracefully to full-width free-form
 * editing mode.
 *
 * @param {string | null | undefined} mapFilePath - Absolute path to the `.map.json` file.
 * @param {object | null | undefined} mapObj - Parsed board map object (checked for optional `.catalog`).
 * @returns {object | null} Parsed catalog JSON object, or `null` if none is available or readable.
 *
 * @example
 * // Auto-discovering a sibling board.catalog.json next to board.map.json
 * const catalog = loadCatalogForMap('/fw/boards/stm32f411/board.map.json', { schema_version: 1 });
 * // => { mcu: 'STM32F411CEU6', package: 'UFQFPN48', pins: [...] }
 *
 * @example
 * // Resolving an explicit relative catalog path stored in mapObj.catalog
 * const catalog = loadCatalogForMap('/fw/app.map.json', { catalog: '../catalogs/rp2040.catalog.json' });
 *
 * @example
 * // Missing catalog returns null without throwing
 * loadCatalogForMap('/fw/custom/board.map.json', {});
 * // => null
 */
function loadCatalogForMap(mapFilePath, mapObj) {
  if (!mapFilePath) return null;
  const dir = path.dirname(mapFilePath);
  const candidates = [];
  if (mapObj && typeof mapObj.catalog === 'string' && mapObj.catalog.trim()) {
    candidates.push(path.resolve(dir, mapObj.catalog));
  }
  candidates.push(path.join(dir, 'board.catalog.json'));
  for (const cand of candidates) {
    try {
      if (fs.existsSync(cand)) {
        return JSON.parse(fs.readFileSync(cand, 'utf8'));
      }
    } catch (_) {
      // Optional catalog: fall back gracefully to free-form editing
    }
  }
  return null;
}

/**
 * VS Code `CustomTextEditorProvider` backing the `kirana.boardMapEditor`
 * Visual Pin-Mux & Board Map Editor for `*.map.json` files.
 *
 * Maintains live bidirectional synchronization between the underlying
 * `TextDocument` (preserving native VS Code undo/redo and split-view Raw JSON
 * editing) and the webview UI. Every edit applies a pure mutation via
 * {@link applyMutation} and writes formatted JSON back through `WorkspaceEdit`.
 *
 * @example
 * const provider = new KiranaBoardMapEditorProvider(context, buildEmbeddedFirmwareCommand);
 * vscode.window.registerCustomEditorProvider('kirana.boardMapEditor', provider, {
 *   webviewOptions: { retainContextWhenHidden: true },
 * });
 */
class KiranaBoardMapEditorProvider {
  /**
   * Creates a new Visual Board Map Editor provider.
   *
   * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
   * @param {(mapPath: string) => Promise<void>} [onBuildEmbedded] - Callback invoked
   *   when the user clicks the toolbar Play button to compile embedded firmware.
   */
  constructor(context, onBuildEmbedded) {
    this.context = context;
    this.onBuildEmbedded = onBuildEmbedded;
  }

  /**
   * Initializes a custom webview panel for a `*.map.json` text document.
   *
   * Generates a per-panel cryptographic CSP nonce, renders the initial HTML
   * payload with catalog layout and validation diagnostics, subscribes to
   * `onDidChangeTextDocument` for live sync, and handles incoming webview
   * messages (`mutate`, `linkCatalog`, `openRaw`, `buildFirmware`).
   *
   * @param {import('vscode').TextDocument} document - Underlying JSON board map document.
   * @param {import('vscode').WebviewPanel} webviewPanel - Webview panel to populate.
   * @returns {Promise<void>}
   */
  async resolveCustomTextEditor(document, webviewPanel) {
    webviewPanel.webview.options = { enableScripts: true };
    const nonce = crypto.randomBytes(16).toString('hex');

    const parseDoc = () => {
      try {
        return JSON.parse(document.getText());
      } catch (_) {
        return { schema_version: 1, name: path.basename(document.fileName), target: 'thumb-freestanding-eabi' };
      }
    };

    const buildPayload = () => {
      const map = parseDoc();
      const catalog = loadCatalogForMap(document.fileName, map);
      const layout = catalog ? computeChipLayout(catalog) : null;
      const validation = validateBoardMap(map, catalog);
      return { map, catalog, layout, validation };
    };

    const initial = buildPayload();
    webviewPanel.webview.html = renderBoardMapHtml(nonce, initial.map, initial.catalog, initial.validation);

    const writeMapToDocument = async (nextMap) => {
      const text = JSON.stringify(nextMap, null, 2) + '\n';
      const edit = new vscode.WorkspaceEdit();
      edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), text);
      await vscode.workspace.applyEdit(edit);
    };

    const changeSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== document.uri.toString()) return;
      webviewPanel.webview.postMessage({ type: 'sync', payload: buildPayload() });
    });

    webviewPanel.onDidDispose(() => changeSub.dispose());

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'mutate' && msg.action) {
        const curMap = parseDoc();
        const catalog = loadCatalogForMap(document.fileName, curMap);
        const nextMap = applyMutation(curMap, catalog, msg.action);
        await writeMapToDocument(nextMap);
      } else if (msg.type === 'linkCatalog') {
        const picked = await vscode.window.showOpenDialog({
          canSelectMany: false,
          openLabel: 'Select board.catalog.json',
          filters: { 'Board Catalog JSON': ['json'] },
        });
        if (!picked || !picked[0]) return;
        const rel = path.relative(path.dirname(document.fileName), picked[0].fsPath).replace(/\\/g, '/');
        const curMap = parseDoc();
        const nextMap = applyMutation(curMap, null, { kind: 'setField', path: 'catalog', value: rel });
        await writeMapToDocument(nextMap);
      } else if (msg.type === 'openRaw') {
        await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
      } else if (msg.type === 'buildFirmware' && typeof this.onBuildEmbedded === 'function') {
        await this.onBuildEmbedded(document.fileName);
      }
    });
  }
}

/**
 * Registers the `kirana.boardMapEditor` custom text editor provider with VS Code.
 *
 * Configures `retainContextWhenHidden: true` so the active tab, selected chip
 * pin, and search filter persist when switching editor tabs. Safely no-ops
 * when loaded outside the VS Code host (for example, during Node unit tests).
 *
 * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
 * @param {(mapPath: string) => Promise<void>} [onBuildEmbedded] - Firmware build handler
 *   triggered by the editor's toolbar Play icon.
 * @returns {void}
 *
 * @example
 * // Called during Desktop extension activation in src/extension.js
 * registerBoardMapEditor(context, (mapPath) => buildEmbeddedFirmwareCommand(mapPath));
 */
function registerBoardMapEditor(context, onBuildEmbedded) {
  if (!vscode) return;
  const provider = new KiranaBoardMapEditorProvider(context, onBuildEmbedded);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider('kirana.boardMapEditor', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );
}

module.exports = {
  detectPinConflicts,
  validateBoardMap,
  computeChipLayout,
  applyMutation,
  loadCatalogForMap,
  renderBoardMapHtml,
  registerBoardMapEditor,
};
