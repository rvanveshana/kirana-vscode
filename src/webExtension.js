// VS Code for the Web (vscode.dev / github.dev) extension entrypoint.
// Runs KiranaLang's WebAssembly runtime directly inside the browser with
// multi-file workspace VFS, live diagnostics, profile switching, and Run in Output.

const vscode = require('vscode');

const MAX_VFS_NAME_BYTES = 128;
const MAX_VFS_FILE_BYTES = 256 * 1024;
const CHECK_DEBOUNCE_MS = 300;
const PROFILE_PRAGMA_RE = /^\s*#\s*kirana\s*:\s*language\s*=\s*(en|kn|knu)\b/i;

let wasmExports = null;
let wasmMemory = null;
let wasmLoadPromise = null;
let diagCollection = null;
let outputChannel = null;
let isCapturingRunOutput = false;
let streamedOutputChunks = [];
let wasmQueue = Promise.resolve();
const debounceTimers = new Map();
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function enqueueWasmTask(fn) {
  const next = wasmQueue.then(fn, fn);
  wasmQueue = next.catch(() => {});
  return next;
}

function logWebError(context, err) {
  outputChannel?.appendLine(`[web:${context}] ${err?.message || err}`);
}

function createWasmImports() {
  return {
    env: {
      kirana_js_write(ptr, len) {
        if (!wasmMemory || !Number.isFinite(ptr) || !Number.isFinite(len) || len <= 0) return;
        try {
          const buf = wasmMemory.buffer;
          if (ptr < 0 || ptr + len > buf.byteLength) return;
          const text = textDecoder.decode(new Uint8Array(buf, ptr, len));
          if (isCapturingRunOutput) {
            streamedOutputChunks.push(text);
            outputChannel?.append(text);
          }
        } catch (err) {
          logWebError('write', err);
        }
      },
      kirana_js_mono_ms() {
        return typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      },
      kirana_js_wall_ms() {
        return Date.now();
      },
      kirana_js_sleep() {},
    },
  };
}

async function loadWasm() {
  const cfg = vscode.workspace.getConfiguration('kirana');
  const wasmUrl = cfg.get(
    'wasmUrl',
    'https://rvanveshana.github.io/kiranalang/kirana-playground.wasm'
  );
  const res = await fetch(wasmUrl);
  if (!res.ok) throw new Error(`Failed to fetch KiranaLang WASM (${res.status}) from ${wasmUrl}`);
  const bytes = await res.arrayBuffer();
  const mod = await WebAssembly.instantiate(bytes, createWasmImports());
  wasmExports = mod.instance.exports;
  wasmMemory = wasmExports.memory || null;
  return wasmExports;
}

function ensureWasm() {
  if (wasmExports) return Promise.resolve(wasmExports);
  if (!wasmLoadPromise) {
    wasmLoadPromise = loadWasm().finally(() => {
      wasmLoadPromise = null;
    });
  }
  return wasmLoadPromise;
}

async function syncWorkspaceToVfs(wasm, activeUri) {
  if (!wasm.kirana_vfs_clear || !wasm.kirana_vfs_set) return;
  wasm.kirana_vfs_clear();
  const files = await vscode.workspace.findFiles('**/*.krn', '**/node_modules/**', 32);
  for (const uri of files) {
    if (uri.toString() === activeUri.toString()) continue;
    try {
      const rel = vscode.workspace.asRelativePath(uri, false).replace(/\\/g, '/');
      const nameBytes = textEncoder.encode(rel);
      if (nameBytes.length > MAX_VFS_NAME_BYTES) {
        outputChannel?.appendLine(`[web:vfs] Skipping "${rel}" (path exceeds ${MAX_VFS_NAME_BYTES} bytes).`);
        continue;
      }
      const data = await vscode.workspace.fs.readFile(uri);
      if (data.length > MAX_VFS_FILE_BYTES) {
        outputChannel?.appendLine(`[web:vfs] Skipping "${rel}" (${data.length} bytes exceeds ${MAX_VFS_FILE_BYTES}-byte WASM buffer limit).`);
        continue;
      }
      const namePtr = wasm.kirana_vfs_name_buffer();
      const bodyPtr = wasm.kirana_wasm_buffer();
      new Uint8Array(wasm.memory.buffer, namePtr, nameBytes.length).set(nameBytes);
      new Uint8Array(wasm.memory.buffer, bodyPtr, data.length).set(data);
      wasm.kirana_vfs_set(namePtr, nameBytes.length, bodyPtr, data.length);
    } catch (err) {
      logWebError('vfs', err);
    }
  }
}

function decodeDiagnostics(wasm) {
  if (!wasm.kirana_diag_ptr || !wasm.kirana_diag_len) return [];
  const ptr = wasm.kirana_diag_ptr();
  const len = wasm.kirana_diag_len();
  if (!len) return [];
  try {
    return JSON.parse(textDecoder.decode(new Uint8Array(wasm.memory.buffer, ptr, len)));
  } catch (err) {
    logWebError('diagnostics', err);
    return [];
  }
}

function checkDocumentInternal(doc) {
  if (!doc || doc.languageId !== 'kirana') return Promise.resolve(null);
  return enqueueWasmTask(async () => {
    try {
      const wasm = await ensureWasm();
      await syncWorkspaceToVfs(wasm, doc.uri);
      const enc = textEncoder.encode(doc.getText());
      if (enc.length > MAX_VFS_FILE_BYTES) {
        outputChannel?.appendLine(`[web:check] File exceeds ${MAX_VFS_FILE_BYTES}-byte WASM limit; skipping check.`);
        return null;
      }
      const ptr = wasm.kirana_wasm_buffer();
      new Uint8Array(wasm.memory.buffer, ptr, enc.length).set(enc);
      wasm.kirana_check(ptr, enc.length, 0);
      const rawDiags = decodeDiagnostics(wasm);
      const vsDiags = rawDiags.map((d) => {
        const line = Math.min(Math.max((d.line || 1) - 1, 0), Math.max(doc.lineCount - 1, 0));
        const lineLen = doc.lineAt(line).text.length;
        const col = Math.min(Math.max((d.column || 1) - 1, 0), lineLen);
        const rawEnd = d.endColumn ? d.endColumn - 1 : col + 2;
        const endCol = lineLen > 0 ? Math.min(Math.max(rawEnd, col + 1), lineLen) : 0;
        const range = new vscode.Range(line, col, line, endCol);
        const msg = d.note ? `${d.message}\nNote: ${d.note}` : d.message;
        const diag = new vscode.Diagnostic(range, msg, vscode.DiagnosticSeverity.Error);
        diag.source = d.code || 'kirana';
        return diag;
      });
      diagCollection.set(doc.uri, vsDiags);
      return vsDiags;
    } catch (err) {
      logWebError('check', err);
      return null;
    }
  });
}

function scheduleDocumentCheck(doc) {
  if (!doc || doc.languageId !== 'kirana') return;
  const key = doc.uri.toString();
  const prev = debounceTimers.get(key);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    debounceTimers.delete(key);
    checkDocumentInternal(doc).catch((err) => logWebError('check-debounced', err));
  }, CHECK_DEBOUNCE_MS);
  debounceTimers.set(key, timer);
}

async function runActiveFileInWeb() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'kirana') {
    vscode.window.showWarningMessage('KiranaLang: Open a .krn file first.');
    return;
  }
  const doc = editor.document;
  outputChannel.show(true);
  outputChannel.clear();

  let needsCheck = false;
  await enqueueWasmTask(async () => {
    isCapturingRunOutput = true;
    streamedOutputChunks = [];
    try {
      const wasm = await ensureWasm();
      await syncWorkspaceToVfs(wasm, doc.uri);
      const enc = textEncoder.encode(doc.getText());
      if (enc.length > MAX_VFS_FILE_BYTES) {
        outputChannel.appendLine(`KiranaLang Web Error: File exceeds ${MAX_VFS_FILE_BYTES}-byte WASM buffer limit.`);
        return;
      }
      const ptr = wasm.kirana_wasm_buffer();
      new Uint8Array(wasm.memory.buffer, ptr, enc.length).set(enc);
      const rc = wasm.kirana_run(ptr, enc.length, 0);
      if (streamedOutputChunks.length > 0) {
        const joined = streamedOutputChunks.join('');
        if (!joined.endsWith('\n')) outputChannel.appendLine('');
      } else if (wasm.kirana_output_ptr && wasm.kirana_output_len) {
        const outPtr = wasm.kirana_output_ptr();
        const outLen = wasm.kirana_output_len();
        const text = outLen > 0 ? textDecoder.decode(new Uint8Array(wasm.memory.buffer, outPtr, outLen)) : '';
        outputChannel.appendLine(text || '(program exited with no output)');
      } else {
        outputChannel.appendLine('(program exited with no output)');
      }
      if (rc < 0) needsCheck = true;
    } catch (err) {
      outputChannel.appendLine(`KiranaLang Web Error: ${err?.message || err}`);
    } finally {
      isCapturingRunOutput = false;
      streamedOutputChunks = [];
    }
  });

  if (needsCheck) {
    await checkDocumentInternal(doc);
  }
}

async function checkActiveFileInWeb() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'kirana') {
    vscode.window.showWarningMessage('KiranaLang: Open a .krn file first.');
    return;
  }
  const diags = await checkDocumentInternal(editor.document);
  if (diags === null) {
    vscode.window.showErrorMessage('KiranaLang: Check failed — see the "KiranaLang (Web)" output channel for details.');
  } else if (diags.length === 0) {
    vscode.window.showInformationMessage('KiranaLang: No errors found.');
  } else {
    vscode.window.showWarningMessage(`KiranaLang: Found ${diags.length} diagnostic(s).`);
  }
}

async function switchProfileInWeb() {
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
  const header = `# kirana: language=${picked.label}`;
  const firstLine = doc.lineAt(0);
  const hasBom = firstLine.text.startsWith('\uFEFF');
  const firstClean = hasBom ? firstLine.text.slice(1) : firstLine.text;
  const hasShebang = firstClean.startsWith('#!');

  await editor.edit((eb) => {
    if (hasShebang) {
      if (doc.lineCount > 1 && PROFILE_PRAGMA_RE.test(doc.lineAt(1).text)) {
        eb.replace(doc.lineAt(1).range, header);
      } else if (doc.lineCount > 1) {
        eb.insert(new vscode.Position(1, 0), header + '\n');
      } else {
        eb.insert(firstLine.range.end, '\n' + header);
      }
    } else if (PROFILE_PRAGMA_RE.test(firstClean)) {
      eb.replace(firstLine.range, (hasBom ? '\uFEFF' : '') + header);
    } else {
      eb.insert(new vscode.Position(0, hasBom ? 1 : 0), header + '\n');
    }
  });
  scheduleDocumentCheck(doc);
}

/**
 * Provides browser-friendly inline CodeLens actions (`▶ Run in Browser (WASM)`
 * and `✓ Check`) at line 0 of `.krn` files in VS Code for the Web
 * (`vscode.dev` / `github.dev`).
 *
 * Respects `kirana.enableCodeLens` and refreshes immediately when the setting
 * changes.
 *
 * @example
 * const provider = new KiranaWebCodeLensProvider();
 * vscode.languages.registerCodeLensProvider({ language: 'kirana' }, provider);
 */
class KiranaWebCodeLensProvider {
  /**
   * Initializes the CodeLens change emitter.
   */
  constructor() {
    this._onDidChangeCodeLenses = new vscode.EventEmitter();
    this.onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;
  }

  /**
   * Fires `onDidChangeCodeLenses` so VS Code refreshes web CodeLens buttons.
   *
   * @returns {void}
   */
  refresh() {
    this._onDidChangeCodeLenses.fire();
  }

  /**
   * Releases the underlying `EventEmitter`.
   *
   * @returns {void}
   */
  dispose() {
    this._onDidChangeCodeLenses.dispose();
  }

  /**
   * Returns Run-in-Browser and Check CodeLens items anchored to `(0, 0)` when
   * `kirana.enableCodeLens` is enabled.
   *
   * @returns {import('vscode').CodeLens[]} CodeLens entries (empty if disabled).
   */
  provideCodeLenses() {
    if (!vscode.workspace.getConfiguration('kirana').get('enableCodeLens', true)) {
      return [];
    }
    const top = new vscode.Range(0, 0, 0, 0);
    return [
      new vscode.CodeLens(top, { title: '▶ Run in Browser (WASM)', command: 'kirana.runFile' }),
      new vscode.CodeLens(top, { title: '✓ Check', command: 'kirana.checkFile' }),
    ];
  }
}

function desktopOnlyNotice(featureName) {
  return () => {
    vscode.window.showInformationMessage(
      `${featureName} requires Desktop VS Code with the KiranaLang CLI installed.`
    );
  };
}

/**
 * Activates the browser extension entrypoint (`browser` field in `package.json`)
 * for VS Code for the Web (`vscode.dev` and `github.dev`).
 *
 * Initializes the `KiranaLang (Web)` output channel, live `kirana` diagnostic
 * collection (300ms debounced WASM checks with multi-file workspace VFS sync up
 * to 32 `.krn` files, 128-byte path limit, and 256 KiB per-file limit),
 * browser CodeLens actions, profile switcher, and full command parity for all
 * contributed commands (displaying a Desktop-only notice for native-only tools
 * such as DAP debugging, `kirana fmt`, KiranaLint, `kpkg`, and embedded builds).
 *
 * Reloads the cached WebAssembly instance whenever `kirana.wasmUrl` changes or
 * the user runs `kirana.restartLsp`.
 *
 * @param {import('vscode').ExtensionContext} context - Extension lifecycle context.
 * @returns {void}
 *
 * @example
 * // Invoked automatically by the VS Code Web Extension Host on vscode.dev / github.dev
 * activate(context);
 */
function activate(context) {
  diagCollection = vscode.languages.createDiagnosticCollection('kirana');
  outputChannel = vscode.window.createOutputChannel('KiranaLang (Web)');
  const codeLensProvider = new KiranaWebCodeLensProvider();

  context.subscriptions.push(
    diagCollection,
    outputChannel,
    codeLensProvider,
    vscode.workspace.onDidOpenTextDocument((doc) => {
      checkDocumentInternal(doc).catch((err) => logWebError('open', err));
    }),
    vscode.workspace.onDidChangeTextDocument((e) => scheduleDocumentCheck(e.document)),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      const key = doc.uri.toString();
      const t = debounceTimers.get(key);
      if (t) {
        clearTimeout(t);
        debounceTimers.delete(key);
      }
      diagCollection.delete(doc.uri);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('kirana.enableCodeLens')) {
        codeLensProvider.refresh();
      }
      if (e.affectsConfiguration('kirana.wasmUrl')) {
        wasmExports = null;
        wasmMemory = null;
        wasmLoadPromise = null;
      }
    }),
    vscode.languages.registerCodeLensProvider({ language: 'kirana' }, codeLensProvider),
    vscode.commands.registerCommand('kirana.runFile', runActiveFileInWeb),
    vscode.commands.registerCommand('kirana.testFile', runActiveFileInWeb),
    vscode.commands.registerCommand('kirana.runProject', runActiveFileInWeb),
    vscode.commands.registerCommand('kirana.checkFile', checkActiveFileInWeb),
    vscode.commands.registerCommand('kirana.switchProfile', switchProfileInWeb),
    vscode.commands.registerCommand('kirana.debugFile', desktopOnlyNotice('Interactive debugging')),
    vscode.commands.registerCommand('kirana.formatFile', desktopOnlyNotice('Code formatting (kirana fmt)')),
    vscode.commands.registerCommand('kirana.manageToolchain', desktopOnlyNotice('Toolchain version management')),
    vscode.commands.registerCommand('kirana.installVersion', desktopOnlyNotice('Installing KiranaLang versions')),
    vscode.commands.registerCommand('kirana.updateToolchain', desktopOnlyNotice('Updating the KiranaLang toolchain')),
    vscode.commands.registerCommand('kirana.lintFile', desktopOnlyNotice('KiranaLint static analysis')),
    vscode.commands.registerCommand('kirana.lintWorkspace', desktopOnlyNotice('KiranaLint workspace analysis')),
    vscode.commands.registerCommand('kirana.buildFile', desktopOnlyNotice('Native AOT builds (kirana build)')),
    vscode.commands.registerCommand('kirana.buildEmbedded', desktopOnlyNotice('Embedded firmware builds (kirana build --embedded)')),
    vscode.commands.registerCommand('kirana.selectBoardMap', desktopOnlyNotice('Embedded board map selection')),
    vscode.commands.registerCommand('kirana.openBoardMapEditor', desktopOnlyNotice('Visual Board Map Editor')),
    vscode.commands.registerCommand('kirana.addPackage', desktopOnlyNotice('KiranaPkg (kpkg) package management')),
    vscode.commands.registerCommand('kirana.removePackage', desktopOnlyNotice('KiranaPkg (kpkg) package removal')),
    vscode.commands.registerCommand('kirana.syncPackages', desktopOnlyNotice('KiranaPkg (kpkg) project sync')),
    vscode.commands.registerCommand('kirana.refreshEcosystem', desktopOnlyNotice('Kirana Ecosystem view')),
    vscode.commands.registerCommand('kirana.buildDocs', desktopOnlyNotice('KiranaDoc static site generation')),
    vscode.commands.registerCommand('kirana.generateReport', desktopOnlyNotice('KiranaReport test reporting')),
    vscode.commands.registerCommand('kirana.restartLsp', () => {
      wasmExports = null;
      wasmMemory = null;
      wasmLoadPromise = null;
      vscode.window.showInformationMessage('KiranaLang Web WASM runtime reset.');
    })
  );

  for (const doc of vscode.workspace.textDocuments) {
    checkDocumentInternal(doc).catch((err) => logWebError('init', err));
  }
}

/**
 * Deactivates the Web extension entrypoint, clearing all pending diagnostic
 * debounce timers and releasing references to the instantiated WebAssembly
 * module and linear memory.
 *
 * @returns {void}
 *
 * @example
 * // Invoked by VS Code Web Extension Host on shutdown or reload
 * deactivate();
 */
function deactivate() {
  for (const timer of debounceTimers.values()) {
    clearTimeout(timer);
  }
  debounceTimers.clear();
  wasmExports = null;
  wasmMemory = null;
  wasmLoadPromise = null;
}

module.exports = { activate, deactivate };
