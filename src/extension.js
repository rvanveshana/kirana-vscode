const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const toolchain = require('./toolchain');
const { registerDebugger } = require('./debugger');
const { registerLinter } = require('./linter');
const { registerBoardMapEditor } = require('./boardMapEditor');
const kpkgBridge = require('./kpkgBridge');
const { registerEcosystemView } = require('./ecosystemView');

let vscode = null;
let LanguageClient = null;
let TransportKind = null;
try {
  vscode = require('vscode');
  ({ LanguageClient, TransportKind } = require('vscode-languageclient/node'));
} catch (_) {
  vscode = null;
}

const PROFILE_PRAGMA_RE = /^\s*#\s*kirana\s*:\s*language\s*=\s*(en|kn|knu)\b/i;

let client;
let outputChannel;
let profileStatusBar;
let runStatusBar;
let versionStatusBar;
let activeToolchain = null;
let selectedBoardMap = null;
const toolchainCache = new Map();

/**
 * Detects the KiranaLang source language profile (`en`, `kn`, or `knu`) from
 * the leading lines of a `.krn` file.
 *
 * Strips a leading UTF-8 BOM (`\uFEFF`) if present on line 0 and skips a Unix
 * `#!` shebang on line 0 so the pragma on line 1 is inspected instead. Matching
 * is case-insensitive against `# kirana: language=<en|kn|knu>`. Returns `'en'`
 * when no valid pragma is found or when `lines` is empty/non-array.
 *
 * @param {string[]} lines - Leading source lines (typically lines 0 and 1).
 * @returns {'en' | 'kn' | 'knu'} Normalized lowercase language profile code.
 *
 * @example
 * // Standard English or Kannada Unicode pragma on line 0
 * detectProfileFromLines(['# kirana: language=knu', 'ಕ್ರಿಯೆ ಮುಖ್ಯ():']);
 * // => 'knu'
 *
 * @example
 * // Shebang on line 0 with UTF-8 BOM and Kanglish pragma on line 1
 * detectProfileFromLines(['\uFEFF#!/usr/bin/env kirana', '# kirana: language=kn']);
 * // => 'kn'
 *
 * @example
 * // Missing pragma or empty input defaults to English
 * detectProfileFromLines(['print("hello")']);
 * // => 'en'
 */
function detectProfileFromLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return 'en';
  const rawFirst = String(lines[0] || '');
  const firstClean = rawFirst.startsWith('\uFEFF') ? rawFirst.slice(1) : rawFirst;
  const candidate = firstClean.startsWith('#!') ? String(lines[1] || '') : firstClean;
  const m = candidate.match(PROFILE_PRAGMA_RE);
  return m ? m[1].toLowerCase() : 'en';
}

/**
 * Detects the active KiranaLang language profile from a VS Code `TextDocument`.
 *
 * Reads only the first two lines of the document and delegates to
 * {@link detectProfileFromLines}, avoiding full-document allocation during
 * status bar updates and document edit events.
 *
 * @param {import('vscode').TextDocument | null | undefined} document - Open `.krn` document.
 * @returns {'en' | 'kn' | 'knu'} Active language profile (`'en'` when document is null or empty).
 *
 * @example
 * // Inspecting the active editor's document
 * const profile = detectProfile(vscode.window.activeTextEditor?.document);
 * // => 'en' | 'kn' | 'knu'
 *
 * @example
 * // Safely handling a null/empty document
 * detectProfile(null);
 * // => 'en'
 */
function detectProfile(document) {
  if (!document || document.lineCount === 0) return 'en';
  const lines = [document.lineAt(0).text];
  if (document.lineCount > 1) lines.push(document.lineAt(1).text);
  return detectProfileFromLines(lines);
}

/**
 * Computes the minimal text edit operation needed to switch a `.krn` file's
 * language pragma without disturbing a leading UTF-8 BOM or `#!` shebang line.
 *
 * Pure helper separated from the VS Code editor API for deterministic unit
 * testing. Returns either a full-line replacement (`replaceLine`) when a
 * `# kirana: language=...` pragma already exists, or a positional insertion
 * (`insertAt`) immediately after any BOM or shebang line.
 *
 * @param {string[]} lines - Leading lines of the file (at least line 0, and line 1 if present).
 * @param {'en' | 'kn' | 'knu'} profile - Target language profile to write.
 * @returns {{ action: 'replaceLine', line: number, text: string } | { action: 'insertAt', line: number, col: number, text: string }}
 *   Planned edit instruction ready to apply via `TextEditorEdit`.
 *
 * @example
 * // Replacing an existing pragma while preserving a UTF-8 BOM
 * planProfileSwitch(['\uFEFF# kirana: language=en', 'x = 1'], 'knu');
 * // => { action: 'replaceLine', line: 0, text: '\uFEFF# kirana: language=knu' }
 *
 * @example
 * // Inserting a pragma below a shebang line when none exists yet
 * planProfileSwitch(['#!/usr/bin/env kirana', 'print("hi")'], 'kn');
 * // => { action: 'insertAt', line: 1, col: 0, text: '# kirana: language=kn\n' }
 *
 * @example
 * // Single-line file containing only a shebang (appends a newline + pragma)
 * planProfileSwitch(['#!/usr/bin/env kirana'], 'knu');
 * // => { action: 'insertAt', line: 0, col: 21, text: '\n# kirana: language=knu' }
 */
function planProfileSwitch(lines, profile) {
  const header = `# kirana: language=${profile}`;
  const rawFirst = lines.length > 0 ? String(lines[0] || '') : '';
  const hasBom = rawFirst.startsWith('\uFEFF');
  const firstClean = hasBom ? rawFirst.slice(1) : rawFirst;
  const hasShebang = firstClean.startsWith('#!');

  if (hasShebang) {
    if (lines.length > 1 && PROFILE_PRAGMA_RE.test(String(lines[1] || ''))) {
      return { action: 'replaceLine', line: 1, text: header };
    }
    if (lines.length > 1) {
      return { action: 'insertAt', line: 1, col: 0, text: `${header}\n` };
    }
    return { action: 'insertAt', line: 0, col: rawFirst.length, text: `\n${header}` };
  }

  if (PROFILE_PRAGMA_RE.test(firstClean)) {
    return { action: 'replaceLine', line: 0, text: (hasBom ? '\uFEFF' : '') + header };
  }

  return { action: 'insertAt', line: 0, col: hasBom ? 1 : 0, text: `${header}\n` };
}

function findProjectRoot(filePath) {
  let dir = path.dirname(filePath);
  for (let i = 0; i < 16; i++) {
    if (fs.existsSync(path.join(dir, 'kirana.json'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath));
  return folder ? folder.uri.fsPath : path.dirname(filePath);
}

function getActiveProjectContext() {
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.uri.scheme === 'file') {
    const filePath = editor.document.fileName;
    const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri) || null;
    return { root: findProjectRoot(filePath), folder };
  }
  const firstFolder = vscode.workspace.workspaceFolders?.[0] || null;
  return { root: firstFolder ? firstFolder.uri.fsPath : null, folder: firstFolder };
}

function getActiveProjectRoot() {
  return getActiveProjectContext().root;
}

function invalidateToolchainCache(root = null) {
  if (root) {
    toolchainCache.delete(root);
  } else {
    toolchainCache.clear();
  }
}

async function refreshToolchain(promptIfMissing = false, force = false) {
  const { root, folder } = getActiveProjectContext();
  const cacheKey = root || '__global__';

  if (!force && toolchainCache.has(cacheKey)) {
    activeToolchain = toolchainCache.get(cacheKey);
  } else {
    activeToolchain = await toolchain.resolveToolchain(root, { folderUri: folder?.uri });
    toolchainCache.set(cacheKey, activeToolchain);
  }

  updateStatusBar(vscode.window.activeTextEditor);

  if (promptIfMissing && !activeToolchain.installed) {
    if (activeToolchain.pinnedTag) {
      const action = await vscode.window.showWarningMessage(
        `This project pins KiranaLang ${activeToolchain.pinnedTag} in kirana.json, which is not installed yet.`,
        `Install ${activeToolchain.pinnedTag}`,
        'Choose Another Version'
      );
      if (action === `Install ${activeToolchain.pinnedTag}`) {
        await installAndActivateVersion(activeToolchain.pinnedTag, false);
      } else if (action === 'Choose Another Version') {
        await manageToolchainCommand();
      }
    } else {
      const action = await vscode.window.showWarningMessage(
        'KiranaLang CLI was not found on your system.',
        'Install Latest KiranaLang',
        'Select Existing Binary'
      );
      if (action === 'Install Latest KiranaLang') {
        await updateToLatestCommand();
      } else if (action === 'Select Existing Binary') {
        await selectCustomBinaryCommand();
      }
    }
  }
  return activeToolchain;
}

async function getCliPath() {
  if (!activeToolchain || !activeToolchain.installed) {
    await refreshToolchain(false, false);
  }
  const fallback = process.platform === 'win32' ? 'kirana.exe' : 'kirana';
  if (activeToolchain?.cliPath) return activeToolchain.cliPath;
  if (vscode.workspace.isTrusted) {
    return vscode.workspace.getConfiguration('kirana').get('cliPath', fallback) || fallback;
  }
  const globalCli = vscode.workspace.getConfiguration('kirana').inspect('cliPath')?.globalValue;
  return (globalCli && String(globalCli).trim()) || fallback;
}

// Run kirana directly via ProcessExecution (never hijacked by Python .venv shell activation!)
async function executeKiranaTask(subcommand, useProjectEntry = false) {
  const editor = vscode.window.activeTextEditor;
  if (!useProjectEntry) {
    if (!editor || editor.document.languageId !== 'kirana') {
      vscode.window.showWarningMessage('KiranaLang: Open a .krn file first.');
      return;
    }
    if (editor.document.isUntitled) {
      vscode.window.showWarningMessage('KiranaLang: Save the .krn file before running.');
      return;
    }
    if (editor.document.isDirty) {
      const saved = await editor.document.save();
      if (!saved) return;
    }
  } else if (editor && editor.document.languageId === 'kirana' && editor.document.isDirty) {
    const saved = await editor.document.save();
    if (!saved) return;
  }

  const filePath = !useProjectEntry && editor ? editor.document.fileName : null;
  const { root, folder } = getActiveProjectContext();
  const cwd = filePath
    ? findProjectRoot(filePath)
    : (root || process.cwd());
  const cli = await getCliPath();
  if (!activeToolchain || !activeToolchain.installed) {
    await refreshToolchain(true, true);
    if (!activeToolchain || !activeToolchain.installed) return;
  }
  const resolvedCli = activeToolchain.cliPath || cli;
  const args = useProjectEntry ? [subcommand] : [subcommand, filePath];
  const label = useProjectEntry
    ? `kirana ${subcommand} (project)`
    : `kirana ${subcommand} ${path.basename(filePath)}`;

  const execution = new vscode.ProcessExecution(resolvedCli, args, { cwd });
  const scope = (filePath && vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath)))
    || folder
    || vscode.TaskScope.Workspace;
  const task = new vscode.Task(
    { type: 'kirana', command: subcommand },
    scope,
    label,
    'KiranaLang',
    execution
  );
  task.presentationOptions = {
    reveal: vscode.TaskRevealKind.Always,
    panel: vscode.TaskPanelKind.Dedicated,
    clear: true,
    focus: subcommand === 'debug',
    showReuseMessage: false,
  };
  await vscode.tasks.executeTask(task);
}

// Native DocumentFormattingEditProvider powered by `kirana fmt` (supports Shift+Alt+F & Format on Save)
async function formatDocumentWithCli(document) {
  const cli = await getCliPath();
  const startVersion = document.version;
  const originalText = document.getText();
  return new Promise((resolve) => {
    const tmpFile = path.join(os.tmpdir(), `kirana-fmt-${Date.now()}-${Math.random().toString(36).slice(2)}.krn`);
    try {
      fs.writeFileSync(tmpFile, originalText, 'utf8');
    } catch (_) {
      return resolve([]);
    }
    execFile(cli, ['fmt', tmpFile], { timeout: 8000, windowsHide: true }, (err) => {
      try {
        if (err) {
          outputChannel?.appendLine(`[fmt] ${err.message}`);
          return resolve([]);
        }
        if (document.version !== startVersion) {
          return resolve([]);
        }
        const formatted = fs.readFileSync(tmpFile, 'utf8');
        if (formatted === originalText) return resolve([]);
        const fullRange = new vscode.Range(
          document.positionAt(0),
          document.positionAt(originalText.length)
        );
        resolve([vscode.TextEdit.replace(fullRange, formatted)]);
      } catch (readErr) {
        outputChannel?.appendLine(`[fmt] ${readErr?.message || readErr}`);
        resolve([]);
      } finally {
        try { fs.unlinkSync(tmpFile); } catch (_) {}
      }
    });
  });
}

/**
 * Provides inline Run, Debug, Format, and conditional Run Tests CodeLens
 * actions at line 0 of open `.krn` documents.
 *
 * Controlled by the `kirana.enableCodeLens` setting; fires
 * `onDidChangeCodeLenses` when configuration changes so VS Code refreshes the
 * editor header immediately.
 *
 * @example
 * const provider = new KiranaCodeLensProvider();
 * vscode.languages.registerCodeLensProvider({ language: 'kirana' }, provider);
 * // Later, after `kirana.enableCodeLens` changes:
 * provider.refresh();
 */
class KiranaCodeLensProvider {
  /**
   * Initializes the CodeLens change emitter.
   */
  constructor() {
    this._onDidChangeCodeLenses = new vscode.EventEmitter();
    this.onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;
  }

  /**
   * Notifies VS Code to re-query CodeLenses for visible `.krn` editors.
   *
   * @returns {void}
   */
  refresh() {
    this._onDidChangeCodeLenses.fire();
  }

  /**
   * Releases the underlying VS Code `EventEmitter`.
   *
   * @returns {void}
   */
  dispose() {
    this._onDidChangeCodeLenses.dispose();
  }

  /**
   * Computes CodeLens items anchored to `(0, 0)` of `document`.
   *
   * Always includes Run, Debug, and Format when `kirana.enableCodeLens` is
   * enabled, and appends a `Run Tests` lens when the document references
   * `TestSuite` or `kirana.testing`, or has a filename starting with `test_`.
   *
   * @param {import('vscode').TextDocument} document - Target KiranaLang document.
   * @returns {import('vscode').CodeLens[]} CodeLens entries (empty if disabled).
   */
  provideCodeLenses(document) {
    if (!vscode.workspace.getConfiguration('kirana').get('enableCodeLens', true)) {
      return [];
    }
    const topRange = new vscode.Range(0, 0, 0, 0);
    const lenses = [
      new vscode.CodeLens(topRange, { title: '▶ Run', command: 'kirana.runFile', tooltip: 'Run this .krn file directly with kirana' }),
      new vscode.CodeLens(topRange, { title: '🐞 Debug', command: 'kirana.debugFile', tooltip: 'Launch interactive KiranaLang debugger' }),
      new vscode.CodeLens(topRange, { title: '✨ Format', command: 'kirana.formatFile', tooltip: 'Format this .krn file' }),
    ];
    const text = document.getText();
    if (text.includes('TestSuite') || text.includes('kirana.testing') || path.basename(document.fileName).startsWith('test_')) {
      lenses.push(new vscode.CodeLens(topRange, { title: '🧪 Run Tests', command: 'kirana.testFile', tooltip: 'Run with kirana test' }));
    }
    return lenses;
  }
}

function updateStatusBar(editor) {
  if (!profileStatusBar || !runStatusBar || !versionStatusBar) return;
  if (editor && editor.document.languageId === 'kirana') {
    const prof = detectProfile(editor.document);
    const label = prof === 'knu' ? 'knu (ಕನ್ನಡ)' : prof === 'kn' ? 'kn (Kanglish)' : 'en (English)';
    profileStatusBar.text = `$(globe) Kirana: ${label}`;
    profileStatusBar.show();
    runStatusBar.show();
    if (activeToolchain && activeToolchain.installed) {
      versionStatusBar.text = `$(rocket) Kirana v${activeToolchain.version.replace(/^v/i, '')}`;
      versionStatusBar.tooltip = `KiranaLang ${activeToolchain.version} (${activeToolchain.source})\n${activeToolchain.cliPath}\nClick to switch, install, or update version`;
      versionStatusBar.backgroundColor = undefined;
    } else {
      versionStatusBar.text = '$(warning) Install KiranaLang';
      versionStatusBar.tooltip = 'KiranaLang CLI not detected — click to install or select version';
      versionStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    }
    versionStatusBar.show();
  } else {
    profileStatusBar.hide();
    runStatusBar.hide();
    versionStatusBar.hide();
  }
}

async function switchLanguageProfile() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'kirana') {
    vscode.window.showWarningMessage('KiranaLang: Open a .krn file to switch its language profile.');
    return;
  }
  const picked = await vscode.window.showQuickPick(
    [
      { label: 'en', description: 'English profile (# kirana: language=en)' },
      { label: 'kn', description: 'Kanglish profile (# kirana: language=kn)' },
      { label: 'knu', description: 'Kannada Unicode profile (# kirana: language=knu)' },
    ],
    { placeHolder: 'Select KiranaLang language profile for this file' }
  );
  if (!picked) return;

  const doc = editor.document;
  const lines = [doc.lineAt(0).text];
  if (doc.lineCount > 1) lines.push(doc.lineAt(1).text);
  const plan = planProfileSwitch(lines, picked.label);

  await editor.edit((eb) => {
    if (plan.action === 'replaceLine') {
      eb.replace(doc.lineAt(plan.line).range, plan.text);
    } else {
      eb.insert(new vscode.Position(plan.line, plan.col), plan.text);
    }
  });
  updateStatusBar(editor);
}

async function installAndActivateVersion(tag, alsoSetGlobal) {
  try {
    const installed = await toolchain.installReleaseVersion(tag, alsoSetGlobal, outputChannel);
    const { root, folder } = getActiveProjectContext();
    await toolchain.pinProjectVersion(root, installed.tag, installed.cliPath, installed.lspPath, {
      folderUri: folder?.uri,
    });
    invalidateToolchainCache();
    await refreshToolchain(false, true);
    await restartLspClient();
    vscode.window.showInformationMessage(`KiranaLang ${installed.tag} installed and activated for this workspace.`);
  } catch (err) {
    vscode.window.showErrorMessage(`KiranaLang install failed: ${err?.message || err}`);
  }
}

async function installVersionCommand() {
  try {
    const releases = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'KiranaLang: Fetching releases…' },
      () => toolchain.fetchReleases()
    );
    if (!releases.length) {
      vscode.window.showWarningMessage('No GitHub releases found for KiranaLang.');
      return;
    }
    const picked = await vscode.window.showQuickPick(
      releases.map((r, i) => ({
        label: r.tag,
        description: i === 0 ? 'Latest release' : (r.prerelease ? 'Pre-release' : 'Release'),
        detail: r.name,
      })),
      { placeHolder: 'Select a KiranaLang version to install' }
    );
    if (!picked) return;
    await installAndActivateVersion(picked.label, false);
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to fetch KiranaLang releases: ${err?.message || err}`);
  }
}

async function updateToLatestCommand() {
  try {
    const releases = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'KiranaLang: Checking latest release…' },
      () => toolchain.fetchReleases()
    );
    if (!releases.length) {
      vscode.window.showWarningMessage('No GitHub releases found for KiranaLang.');
      return;
    }
    const latest = releases[0].tag;
    await installAndActivateVersion(latest, true);
  } catch (err) {
    vscode.window.showErrorMessage(`KiranaLang update failed: ${err?.message || err}`);
  }
}

async function selectCustomBinaryCommand() {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: 'Select kirana executable',
    filters: process.platform === 'win32' ? { Executable: ['exe'] } : undefined,
  });
  if (!picked || !picked[0]) return;
  const cliPath = picked[0].fsPath;
  const { root, folder } = getActiveProjectContext();
  const lspPath = toolchain.candidateLspForCli(cliPath);
  await toolchain.pinProjectVersion(root, null, cliPath, lspPath, {
    folderUri: folder?.uri,
    clearPinnedVersion: true,
  });
  invalidateToolchainCache();
  await refreshToolchain(false, true);
  await restartLspClient();
  vscode.window.showInformationMessage(`KiranaLang binary set to ${cliPath}`);
}

async function manageToolchainCommand() {
  const installedList = toolchain.listInstalledVersions();
  const items = [
    { label: '$(cloud-download) Update to Latest KiranaLang Release', action: 'update', description: 'Download & set as global + project version' },
    { label: '$(versions) Install Specific Version (Per-Project)…', action: 'install', description: 'Pick any release tag (v0.5, v0.4, …)' },
    { label: '$(folder-opened) Browse for Local kirana Binary…', action: 'browse', description: 'Use a custom executable path' },
  ];
  for (const inst of installedList) {
    items.push({
      label: `$(check) Use ${inst.label}`,
      action: 'use',
      description: inst.source,
      detail: inst.cliPath,
      installed: inst,
    });
  }
  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: activeToolchain?.installed
      ? `Active: KiranaLang ${activeToolchain.version} (${activeToolchain.source})`
      : 'KiranaLang not installed — choose an action',
  });
  if (!picked) return;
  if (picked.action === 'update') return updateToLatestCommand();
  if (picked.action === 'install') return installVersionCommand();
  if (picked.action === 'browse') return selectCustomBinaryCommand();
  if (picked.action === 'use' && picked.installed) {
    const { root, folder } = getActiveProjectContext();
    const tag = picked.installed.source === 'managed' ? picked.installed.label : null;
    await toolchain.pinProjectVersion(root, tag, picked.installed.cliPath, picked.installed.lspPath, {
      folderUri: folder?.uri,
      clearPinnedVersion: !tag,
    });
    invalidateToolchainCache();
    await refreshToolchain(false, true);
    await restartLspClient();
    vscode.window.showInformationMessage(`Switched project to KiranaLang ${picked.installed.label}.`);
  }
}

async function restartLspClient() {
  if (client) {
    const previous = client;
    client = undefined;
    await previous.stop().catch(() => {});
  }
  await startClient();
}

async function startClient() {
  if (!activeToolchain) {
    await refreshToolchain(false, false);
  }
  const fallbackLsp = process.platform === 'win32' ? 'kirana-lsp.exe' : 'kirana-lsp';
  let lspPath = activeToolchain?.lspPath;
  if (!lspPath) {
    const cfg = vscode.workspace.getConfiguration('kirana');
    lspPath = vscode.workspace.isTrusted
      ? (cfg.get('lspPath', fallbackLsp) || fallbackLsp)
      : (String(cfg.inspect('lspPath')?.globalValue || '').trim() || fallbackLsp);
  }

  const serverOptions = {
    run: { command: lspPath, transport: TransportKind.stdio },
    debug: { command: lspPath, transport: TransportKind.stdio },
  };

  const clientOptions = {
    documentSelector: [{ scheme: 'file', language: 'kirana' }],
    outputChannel,
  };

  const nextClient = new LanguageClient('kiranaLsp', 'KiranaLang Language Server', serverOptions, clientOptions);
  client = nextClient;
  try {
    await nextClient.start();
  } catch (err) {
    if (client === nextClient) client = undefined;
    outputChannel?.appendLine(
      `[lsp] Failed to start '${lspPath}' (${err?.message || err}). Language server features (diagnostics, completion, hover, go-to-definition) are unavailable until kirana-lsp is installed or configured.`
    );
  }
}

async function selectBoardMapCommand() {
  const uris = await vscode.workspace.findFiles('**/*.map.json', '**/node_modules/**', 50);
  const items = uris.map((u) => ({
    label: path.basename(u.fsPath),
    description: vscode.workspace.asRelativePath(u, false),
    fsPath: u.fsPath,
  }));
  const seen = new Set(items.map((i) => path.normalize(i.fsPath).toLowerCase()));
  const discovered = kpkgBridge.discoverBoardMaps(getActiveProjectRoot() || '');
  for (const b of discovered) {
    const norm = path.normalize(b.mapPath).toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    items.push({
      label: `$(chip) ${b.board}`,
      description: `${b.target || b.id} (${b.source})`,
      detail: b.mapPath,
      fsPath: b.mapPath,
    });
  }
  items.push({ label: '$(folder-opened) Browse for board.map.json…', fsPath: null });
  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: 'Select board.map.json for KiranaLang --embedded builds',
  });
  if (!picked) return null;
  if (picked.fsPath) {
    selectedBoardMap = picked.fsPath;
  } else {
    const browsed = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Board Map JSON': ['json'] },
      openLabel: 'Select board.map.json',
    });
    if (!browsed || !browsed[0]) return null;
    selectedBoardMap = browsed[0].fsPath;
  }
  vscode.window.showInformationMessage(`Active embedded board map: ${path.basename(selectedBoardMap)}`);
  return selectedBoardMap;
}

async function buildEmbeddedFirmwareCommand(explicitMapPath = null) {
  const mapPath = (typeof explicitMapPath === 'string' && explicitMapPath)
    ? explicitMapPath
    : (selectedBoardMap || (await selectBoardMapCommand()));
  if (!mapPath) return;
  selectedBoardMap = mapPath;

  let krnFile = null;
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === 'kirana' && !editor.document.isUntitled) {
    if (editor.document.isDirty) await editor.document.save();
    krnFile = editor.document.fileName;
  } else {
    const krnUris = await vscode.workspace.findFiles('**/*.krn', '**/node_modules/**', 50);
    const pickedKrn = await vscode.window.showQuickPick(
      krnUris.map((u) => ({ label: path.basename(u.fsPath), description: vscode.workspace.asRelativePath(u, false), fsPath: u.fsPath })),
      { placeHolder: 'Select .krn embedded firmware entry file to compile' }
    );
    if (!pickedKrn) return;
    krnFile = pickedKrn.fsPath;
  }

  const fmtPick = await vscode.window.showQuickPick(
    [
      { label: '.bin', description: 'Flashable raw binary (ST-Link / esptool / bossac / dfu-util)', ext: '.bin', staticLib: false },
      { label: '.hex', description: 'Flashable Intel HEX (STM32Cube / nrfjprog / openocd)', ext: '.hex', staticLib: false },
      { label: '.elf', description: 'Linked ELF image for GDB / OpenOCD / probe-rs', ext: '.elf', staticLib: false },
      { label: '.a + .h (Static Library)', description: 'C static archive + header for ESP-IDF / Zephyr / FreeRTOS', ext: '.a', staticLib: true },
      { label: '.o (Relocatable Object)', description: 'Bare-metal object file', ext: '.o', staticLib: false },
    ],
    { placeHolder: 'Select embedded firmware output format' }
  );
  if (!fmtPick) return;

  const cli = await getCliPath();
  if (!activeToolchain || !activeToolchain.installed) {
    await refreshToolchain(true, true);
    if (!activeToolchain || !activeToolchain.installed) return;
  }
  const cwd = findProjectRoot(krnFile);
  const stem = path.basename(krnFile, '.krn');
  const outName = fmtPick.staticLib ? `lib${stem}.a` : `${stem}${fmtPick.ext}`;
  const outPath = path.join(cwd, 'dist', outName);
  const args = ['build', '--embedded'];
  if (fmtPick.staticLib) args.push('--static-lib');
  args.push('--map', mapPath, krnFile, '-o', outPath);

  const execution = new vscode.ProcessExecution(activeToolchain.cliPath || cli, args, { cwd });
  const task = new vscode.Task(
    { type: 'kirana', command: 'build-embedded' },
    vscode.TaskScope.Workspace,
    `kirana build --embedded (${outName})`,
    'KiranaLang',
    execution
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Dedicated, clear: true };
  await vscode.tasks.executeTask(task);
}

async function openBoardMapEditorCommand() {
  const editor = vscode.window.activeTextEditor;
  let targetUri = null;
  if (editor && editor.document.fileName.endsWith('.map.json')) {
    targetUri = editor.document.uri;
  } else {
    const picked = selectedBoardMap || (await selectBoardMapCommand());
    if (picked) targetUri = vscode.Uri.file(picked);
  }
  if (!targetUri) return;
  await vscode.commands.executeCommand('vscode.openWith', targetUri, 'kirana.boardMapEditor');
}

/**
 * Activates the Desktop KiranaLang VS Code extension.
 *
 * Sets up the `KiranaLang` output channel, status bar indicators (language
 * profile, toolchain version, quick run), `kirana.json` file watcher, CodeLens
 * and `kirana fmt` formatting providers, all Desktop Command Palette commands,
 * `kirana-lsp` LanguageClient, DAP debugger, live KiranaLint diagnostics, the
 * Visual Pin-Mux Board Map custom editor, and the Ecosystem sidebar view.
 *
 * Enforces VS Code Workspace Trust: when trust is granted mid-session, clears
 * the toolchain cache, re-resolves binaries, and restarts `kirana-lsp`.
 *
 * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
 * @returns {void}
 *
 * @example
 * // Invoked automatically by VS Code on activationEvents (onLanguage:kirana,
 * // onDebug:kirana, onCustomEditor:kirana.boardMapEditor)
 * activate(context);
 */
function activate(context) {
  outputChannel = vscode.window.createOutputChannel('KiranaLang');
  context.subscriptions.push(outputChannel);

  // Single lifecycle disposable for the active LanguageClient (avoids per-restart subscription leaks)
  context.subscriptions.push({
    dispose: () => {
      if (client) {
        const c = client;
        client = undefined;
        c.stop().catch(() => {});
      }
    },
  });

  profileStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  profileStatusBar.command = 'kirana.switchProfile';
  profileStatusBar.tooltip = 'Click to switch KiranaLang language profile (en / kn / knu)';

  versionStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
  versionStatusBar.command = 'kirana.manageToolchain';

  runStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 102);
  runStatusBar.text = '$(play) Run Kirana';
  runStatusBar.command = 'kirana.runFile';
  runStatusBar.tooltip = 'Run active KiranaLang file (Ctrl+Alt+R)';

  const codeLensProvider = new KiranaCodeLensProvider();
  const manifestWatcher = vscode.workspace.createFileSystemWatcher('**/kirana.json');
  const onManifestChanged = () => {
    invalidateToolchainCache();
    refreshToolchain(false, true).catch((err) => {
      outputChannel?.appendLine(`[toolchain] Manifest refresh failed: ${err?.message || err}`);
    });
  };

  context.subscriptions.push(
    profileStatusBar,
    versionStatusBar,
    runStatusBar,
    codeLensProvider,
    manifestWatcher,
    manifestWatcher.onDidCreate(onManifestChanged),
    manifestWatcher.onDidChange(onManifestChanged),
    manifestWatcher.onDidDelete(onManifestChanged)
  );
  updateStatusBar(vscode.window.activeTextEditor);

  refreshToolchain(true, true)
    .then(() => startClient())
    .catch((err) => {
      outputChannel?.appendLine(`[init] Activation error: ${err?.message || err}`);
    });

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((ed) => {
      updateStatusBar(ed);
      if (ed && ed.document.languageId === 'kirana') {
        refreshToolchain(false, false).catch((err) => {
          outputChannel?.appendLine(`[toolchain] Refresh failed: ${err?.message || err}`);
        });
      }
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (vscode.window.activeTextEditor && e.document === vscode.window.activeTextEditor.document) {
        updateStatusBar(vscode.window.activeTextEditor);
      }
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('kirana.enableCodeLens')) {
        codeLensProvider.refresh();
      }
      if (e.affectsConfiguration('kirana.cliPath') || e.affectsConfiguration('kirana.lspPath')) {
        invalidateToolchainCache();
        refreshToolchain(false, true).catch((err) => {
          outputChannel?.appendLine(`[toolchain] Config refresh failed: ${err?.message || err}`);
        });
      }
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      invalidateToolchainCache();
      refreshToolchain(false, true)
        .then(() => restartLspClient())
        .catch((err) => {
          outputChannel?.appendLine(`[trust] Workspace trust reload failed: ${err?.message || err}`);
        });
    }),
    vscode.languages.registerCodeLensProvider({ language: 'kirana' }, codeLensProvider),
    vscode.languages.registerDocumentFormattingEditProvider({ language: 'kirana' }, {
      provideDocumentFormattingEdits: (document) => formatDocumentWithCli(document),
    }),
    vscode.commands.registerCommand('kirana.runFile', () => executeKiranaTask('run', false)),
    vscode.commands.registerCommand('kirana.runProject', () => executeKiranaTask('run', true)),
    vscode.commands.registerCommand('kirana.testFile', () => executeKiranaTask('test', false)),
    vscode.commands.registerCommand('kirana.checkFile', () => executeKiranaTask('check', false)),
    vscode.commands.registerCommand('kirana.formatFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'kirana') {
        vscode.window.showWarningMessage('KiranaLang: Open a .krn file to format.');
        return;
      }
      const edits = await formatDocumentWithCli(editor.document);
      if (edits.length > 0) {
        const wsEdit = new vscode.WorkspaceEdit();
        wsEdit.set(editor.document.uri, edits);
        await vscode.workspace.applyEdit(wsEdit);
      }
    }),
    vscode.commands.registerCommand('kirana.switchProfile', switchLanguageProfile),
    vscode.commands.registerCommand('kirana.manageToolchain', manageToolchainCommand),
    vscode.commands.registerCommand('kirana.installVersion', installVersionCommand),
    vscode.commands.registerCommand('kirana.updateToolchain', updateToLatestCommand),
    vscode.commands.registerCommand('kirana.restartLsp', async () => {
      invalidateToolchainCache();
      await refreshToolchain(false, true);
      await restartLspClient();
      vscode.window.showInformationMessage('KiranaLang Language Server restarted.');
    }),
    vscode.commands.registerCommand('kirana.buildFile', () => executeKiranaTask('build', false)),
    vscode.commands.registerCommand('kirana.buildEmbedded', () => buildEmbeddedFirmwareCommand(null)),
    vscode.commands.registerCommand('kirana.selectBoardMap', selectBoardMapCommand),
    vscode.commands.registerCommand('kirana.openBoardMapEditor', openBoardMapEditorCommand)
  );
  registerDebugger(context, getCliPath);
  registerLinter(context, outputChannel);
  registerBoardMapEditor(context, buildEmbeddedFirmwareCommand);
  const ecosystemProvider = registerEcosystemView(context, {
    getProjectRoot: getActiveProjectRoot,
    getCliPath,
    getCachedCliPath: () => activeToolchain?.cliPath || '',
    outputChannel,
  });
  context.subscriptions.push(
    manifestWatcher.onDidCreate(() => ecosystemProvider.refresh()),
    manifestWatcher.onDidChange(() => ecosystemProvider.refresh()),
    manifestWatcher.onDidDelete(() => ecosystemProvider.refresh())
  );
}

/**
 * Deactivates the Desktop KiranaLang extension, clearing the per-root toolchain
 * cache and gracefully stopping the active `kirana-lsp` LanguageClient if running.
 *
 * @returns {Promise<void> | undefined} Promise resolving once `kirana-lsp` stops,
 *   or `undefined` if no client was active.
 *
 * @example
 * // Invoked by VS Code when the extension host shuts down or reloads
 * await deactivate();
 */
function deactivate() {
  toolchainCache.clear();
  if (!client) return undefined;
  const c = client;
  client = undefined;
  return c.stop().catch(() => {});
}

module.exports = {
  activate,
  deactivate,
  detectProfile,
  detectProfileFromLines,
  planProfileSwitch,
};
