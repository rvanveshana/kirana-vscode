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

class KiranaBoardMapEditorProvider {
  constructor(context, onBuildEmbedded) {
    this.context = context;
    this.onBuildEmbedded = onBuildEmbedded;
  }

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
