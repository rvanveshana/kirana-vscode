const { execFile } = require('child_process');
const path = require('path');
const vscode = require('vscode');

let warnedMissing = false;

function mapSeverity(sev) {
  if (sev === 'error') return vscode.DiagnosticSeverity.Error;
  if (sev === 'warning') return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

function resolveLinterBin() {
  const cfg = vscode.workspace.getConfiguration('kirana');
  const configured = (cfg.get('lint.executablePath') || '').trim();
  if (configured) return configured;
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
  } catch {
    return null;
  }
}

function applyFindings(collection, report, fallbackUri) {
  const byUri = new Map();
  if (fallbackUri) byUri.set(fallbackUri.fsPath.toLowerCase(), { uri: fallbackUri, list: [] });

  for (const d of (report.findings || [])) {
    const absPath = path.isAbsolute(d.file) ? d.file : (fallbackUri ? fallbackUri.fsPath : d.file);
    const key = absPath.toLowerCase();
    if (!byUri.has(key)) byUri.set(key, { uri: vscode.Uri.file(absPath), list: [] });
    const lineIdx = Math.max(0, (d.line || 1) - 1);
    const colIdx = Math.max(0, (d.col || 1) - 1);
    const range = new vscode.Range(lineIdx, colIdx, lineIdx, colIdx + 20);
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

function runLinterOnTarget(targetPath, cwd, collection, outputChannel, fallbackUri) {
  const cfg = vscode.workspace.getConfiguration('kirana');
  if (!cfg.get('lint.enabled', true)) return;

  const bin = resolveLinterBin();
  const args = buildArgs(targetPath);
  execFile(bin, args, { cwd, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
    if (err && err.code === 'ENOENT') {
      if (!warnedMissing) {
        warnedMissing = true;
        outputChannel.appendLine(`[kiranalint] '${bin}' not found on PATH; configure kirana.lint.executablePath to enable KEP-001/002 diagnostics.`);
      }
      return;
    }
    const report = parseJsonPayload(stdout || '');
    if (report) applyFindings(collection, report, fallbackUri);
  });
}

function registerLinter(context, outputChannel) {
  const collection = vscode.languages.createDiagnosticCollection('kiranalint');
  context.subscriptions.push(collection);

  const lintDoc = (doc) => {
    if (!doc || doc.languageId !== 'kirana' || doc.uri.scheme !== 'file') return;
    const cwd = path.dirname(doc.uri.fsPath);
    runLinterOnTarget(doc.uri.fsPath, cwd, collection, outputChannel, doc.uri);
  };

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(lintDoc),
    vscode.workspace.onDidSaveTextDocument(lintDoc),
    vscode.workspace.onDidCloseTextDocument((doc) => collection.delete(doc.uri)),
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
        runLinterOnTarget(f.uri.fsPath, f.uri.fsPath, collection, outputChannel, null);
      }
    })
  );

  if (vscode.window.activeTextEditor) lintDoc(vscode.window.activeTextEditor.document);
}

module.exports = { registerLinter };
