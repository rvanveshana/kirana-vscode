const { execFile } = require('child_process');
const path = require('path');
const { resolveManagedToolBinary } = require('./kpkgBridge');

let vscode = null;
try {
  vscode = require('vscode');
} catch (_) {
  vscode = null;
}

const LINT_TIMEOUT_MS = 15000;
let warnedMissing = false;

function pathKey(fsPath, platform = process.platform) {
  const norm = path.normalize(fsPath);
  return platform === 'win32' ? norm.toLowerCase() : norm;
}

function resolveDiagnosticPath(diagFile, cwd, fallbackPath) {
  if (!diagFile) return fallbackPath ? path.normalize(fallbackPath) : '';
  if (path.isAbsolute(diagFile)) return path.normalize(diagFile);
  if (cwd) return path.resolve(cwd, diagFile);
  return fallbackPath ? path.normalize(fallbackPath) : path.resolve(diagFile);
}

function computeDiagnosticRange(line, col, lineLength = null, endCol = null) {
  const lineIdx = Math.max(0, (line || 1) - 1);
  const rawStart = Math.max(0, (col || 1) - 1);
  const startCol = typeof lineLength === 'number' ? Math.min(rawStart, lineLength) : rawStart;
  const desiredEnd = typeof endCol === 'number' && endCol > rawStart ? endCol - 1 : startCol + 20;
  let computedEnd;
  if (typeof lineLength === 'number') {
    computedEnd = lineLength === 0 ? 0 : Math.min(Math.max(startCol + 1, desiredEnd), lineLength);
  } else {
    computedEnd = Math.max(startCol + 1, desiredEnd);
  }
  return { line: lineIdx, startCol, endCol: computedEnd };
}

function mapSeverity(sev) {
  if (sev === 'error') return vscode.DiagnosticSeverity.Error;
  if (sev === 'warning') return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

function resolveLinterBin() {
  const cfg = vscode.workspace.getConfiguration('kirana');
  let configured = '';
  if (vscode.workspace.isTrusted) {
    configured = String(cfg.get('lint.executablePath') || '').trim();
  } else {
    configured = String(cfg.inspect('lint.executablePath')?.globalValue || '').trim();
  }
  if (configured) return configured;
  const managed = resolveManagedToolBinary('kiranalint');
  if (managed) return managed;
  return process.platform === 'win32' ? 'kiranalint.exe' : 'kiranalint';
}

function buildArgs(targetPath) {
  const cfg = vscode.workspace.getConfiguration('kirana');
  const args = [targetPath, '--json'];
  if (cfg.get('lint.requireKdoc')) args.push('--kdoc');
  return args;
}

function parseJsonPayload(stdout) {
  const idx = stdout.indexOf('{');
  if (idx < 0) return null;
  try {
    return JSON.parse(stdout.slice(idx));
  } catch (_) {
    return null;
  }
}

function lookupLineLength(fsPath, lineIdx) {
  if (!vscode?.workspace?.textDocuments) return null;
  const targetKey = pathKey(fsPath);
  const doc = vscode.workspace.textDocuments.find(
    (d) => d.uri.scheme === 'file' && pathKey(d.uri.fsPath) === targetKey
  );
  if (!doc || lineIdx < 0 || lineIdx >= doc.lineCount) return null;
  return doc.lineAt(lineIdx).text.length;
}

function applyFindings(collection, report, cwd, fallbackUri) {
  const byUri = new Map();
  if (fallbackUri) {
    byUri.set(pathKey(fallbackUri.fsPath), { uri: fallbackUri, list: [] });
  }

  for (const d of (report.findings || [])) {
    const absPath = resolveDiagnosticPath(d.file, cwd, fallbackUri ? fallbackUri.fsPath : '');
    if (!absPath) continue;
    const key = pathKey(absPath);
    if (!byUri.has(key)) byUri.set(key, { uri: vscode.Uri.file(absPath), list: [] });

    const lineIdx = Math.max(0, (d.line || 1) - 1);
    const lineLen = lookupLineLength(absPath, lineIdx);
    const r = computeDiagnosticRange(d.line, d.col, lineLen, d.endCol);
    const range = new vscode.Range(r.line, r.startCol, r.line, r.endCol);
    const msg = d.hint ? `${d.msg} (${d.hint})` : d.msg;
    const diag = new vscode.Diagnostic(range, msg, mapSeverity(d.severity));
    diag.source = 'kiranalint';
    diag.code = d.code || 'KEP';
    byUri.get(key).list.push(diag);
  }

  for (const { uri, list } of byUri.values()) {
    collection.set(uri, list);
  }
}

function registerLinter(context, outputChannel) {
  const collection = vscode.languages.createDiagnosticCollection('kiranalint');
  const activeProcesses = new Map();

  const cancelProcess = (key) => {
    const prev = activeProcesses.get(key);
    if (prev) {
      prev._kiranaCancelled = true;
      activeProcesses.delete(key);
      try { prev.kill(); } catch (_) {}
    }
  };

  const cancelAllProcesses = () => {
    for (const key of Array.from(activeProcesses.keys())) {
      cancelProcess(key);
    }
  };

  const runLinterOnTarget = (runKey, targetPath, cwd, fallbackUri) => {
    const cfg = vscode.workspace.getConfiguration('kirana');
    if (!cfg.get('lint.enabled', true)) return;

    cancelProcess(runKey);

    const bin = resolveLinterBin();
    const args = buildArgs(targetPath);
    const child = execFile(
      bin,
      args,
      { cwd, timeout: LINT_TIMEOUT_MS, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (activeProcesses.get(runKey) === child) {
          activeProcesses.delete(runKey);
        }
        if (child._kiranaCancelled) return;

        if (err && err.code === 'ENOENT') {
          if (!warnedMissing) {
            warnedMissing = true;
            outputChannel?.appendLine(
              `[kiranalint] '${bin}' not found on PATH; configure kirana.lint.executablePath to enable KEP-001/002 diagnostics.`
            );
          }
          return;
        }

        const report = parseJsonPayload(String(stdout || ''));
        if (report) {
          applyFindings(collection, report, cwd, fallbackUri);
          return;
        }

        if (err) {
          if (err.killed && err.signal) {
            outputChannel?.appendLine(`[kiranalint] Linter timed out after ${LINT_TIMEOUT_MS / 1000}s for ${targetPath}.`);
          } else {
            const detail = String(stderr || err.message || err).trim();
            outputChannel?.appendLine(`[kiranalint] Failed (${err.code ?? 'error'}): ${detail}`);
          }
        }
      }
    );
    activeProcesses.set(runKey, child);
  };

  const lintDoc = (doc) => {
    if (!doc || doc.languageId !== 'kirana' || doc.uri.scheme !== 'file') return;
    const cwd = path.dirname(doc.uri.fsPath);
    runLinterOnTarget(`file:${pathKey(doc.uri.fsPath)}`, doc.uri.fsPath, cwd, doc.uri);
  };

  context.subscriptions.push(
    collection,
    { dispose: cancelAllProcesses },
    vscode.workspace.onDidOpenTextDocument(lintDoc),
    vscode.workspace.onDidSaveTextDocument(lintDoc),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      if (doc.uri.scheme === 'file') {
        cancelProcess(`file:${pathKey(doc.uri.fsPath)}`);
      }
      collection.delete(doc.uri);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('kirana.lint')) return;
      const cfg = vscode.workspace.getConfiguration('kirana');
      if (!cfg.get('lint.enabled', true)) {
        cancelAllProcesses();
        collection.clear();
        return;
      }
      if (e.affectsConfiguration('kirana.lint.executablePath')) {
        warnedMissing = false;
      }
      if (vscode.window.activeTextEditor) {
        lintDoc(vscode.window.activeTextEditor.document);
      }
    }),
    vscode.commands.registerCommand('kirana.lintFile', () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed || ed.document.languageId !== 'kirana') {
        vscode.window.showWarningMessage('KiranaLang: Open a .krn file to lint.');
        return;
      }
      lintDoc(ed.document);
    }),
    vscode.commands.registerCommand('kirana.lintWorkspace', () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) return;
      collection.clear();
      for (const f of folders) {
        runLinterOnTarget(`ws:${pathKey(f.uri.fsPath)}`, f.uri.fsPath, f.uri.fsPath, null);
      }
    })
  );

  if (vscode.window.activeTextEditor) lintDoc(vscode.window.activeTextEditor.document);
}

module.exports = {
  registerLinter,
  pathKey,
  resolveDiagnosticPath,
  computeDiagnosticRange,
  parseJsonPayload,
};
