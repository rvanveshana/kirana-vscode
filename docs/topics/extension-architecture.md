# Extension Architecture

How KiranaLang for VS Code splits Desktop and Web entrypoints, manages `kirana-lsp`, DAP debugging, live KiranaLint, the Visual Pin-Mux custom editor, and the `kpkg` bridge.

---

## Dual-Host Entrypoint Design

`package.json` ships a single `.vsix` bundle targeting both execution hosts:

- **Desktop VS Code (`"main": "./src/extension.js"`)** — full Node.js extension host spawning native processes (`kirana`, `kirana-lsp`, `kiranalint`, `kpkg`, `kiranadoc`, `kiranareport`) and hosting the custom webview editor.
- **VS Code for the Web (`"browser": "./src/webExtension.js"`)** — browser Web Extension Host running KiranaLang's WebAssembly runtime (`kirana-playground.wasm`) with no Node.js filesystem or `child_process` dependencies.

Both hosts share declarative assets directly from `package.json`: TextMate grammar (`syntaxes/kirana.tmLanguage.json`), language configuration (`language-configuration.json`), snippets (`snippets/kirana.json`), offline JSON schemas (`schemas/board.map.schema.json`, `schemas/kirana.schema.json`), menus, keybindings, and all 23 command definitions (verified by the command-parity unit test in `test/extension.test.js`).

```mermaid
flowchart TD
  PKG["package.json (shared grammar, snippets, schemas, commands)"]
  PKG --> DESK["src/extension.js (Desktop Node Host)"]
  PKG --> WEB["src/webExtension.js (Browser Web Host)"]

  DESK --> TC["src/toolchain.js (resolution, HTTPS/SHA-256 install, trust)"]
  DESK --> LSP["vscode-languageclient -> kirana-lsp (stdio)"]
  DESK --> DBG["src/debugger.js -> kirana dap + InlineValues"]
  DESK --> LINT["src/linter.js -> kiranalint --json"]
  DESK --> MAP["src/boardMapEditor.js (CustomTextEditor)"]
  MAP --> VAL["src/boardMapValidator.js (pure validator & reducer)"]
  MAP --> WV["src/boardMapWebview.js (CSP HTML + SVG UI)"]
  DESK --> ECO["src/ecosystemView.js (Activity Bar Tree)"]
  ECO --> KPKG["src/kpkgBridge.js -> kpkg --json"]

  WEB --> WASM["WebAssembly Instance (kirana-playground.wasm)"]
  WASM --> VFS["Workspace VFS Sync (<=32 .krn files, <=256 KiB)"]
```

---

## Module Responsibilities

Every source module under `src/` isolates pure logic from the `vscode` API (guarding `require('vscode')` inside a `try/catch` where needed) so Node's built-in `node --test` runner can unit-test core behaviors without launching an Electron host:

| Module | Role | Key Exports |
| :--- | :--- | :--- |
| `src/extension.js` | Desktop entrypoint, status bar items, `kirana.json` watcher, `ProcessExecution` tasks, `kirana fmt` provider, `KiranaCodeLensProvider`, `LanguageClient` lifecycle | `activate`, `deactivate`, `detectProfile`, `detectProfileFromLines`, `planProfileSwitch` |
| `src/toolchain.js` | Workspace-trust-aware toolchain discovery, semver validation, HTTPS downloads, SHA-256 verification, safe ZIP/tar extraction, `kirana.json` pinning | `resolveToolchain`, `listInstalledVersions`, `fetchReleases`, `installReleaseVersion`, `pinProjectVersion` |
| `src/debugger.js` | DAP executable factory (`kirana dap`), zero-config `F5` provider, `KiranaInlineValuesProvider` with trilingual multiline-aware masking | `registerDebugger`, `KiranaInlineValuesProvider`, `maskStringsAndComments`, `collectInlineVariables` |
| `src/linter.js` | Live KEP-001/002 `kiranalint --json` runner with per-target cancellation, 15s timeout, path normalization, range clamping | `registerLinter`, `pathKey`, `resolveDiagnosticPath`, `computeDiagnosticRange`, `parseJsonPayload` |
| `src/boardMapEditor.js` | `CustomTextEditorProvider` for `*.map.json` with bidirectional `TextDocument` sync and catalog discovery | `registerBoardMapEditor`, `loadCatalogForMap` |
| `src/boardMapValidator.js` | Pure schema/catalog validator, pin-conflict detector, DIP/QFN chip layout calculator, immutable mutation reducer | `validateBoardMap`, `detectPinConflicts`, `computeChipLayout`, `applyMutation` |
| `src/boardMapWebview.js` | CSP-hardened (`script-src 'nonce-...'`) HTML generator, SVG renderer, and tabbed inspector client script | `escapeHtml`, `renderBoardMapHtml` |
| `src/ecosystemView.js` | `TreeDataProvider` for the Activity Bar (`Tools & CLI`, `Embedded SDK & Boards`, `Project Libraries`) and managed tool runners | `EcosystemTreeProvider`, `registerEcosystemView` |
| `src/kpkgBridge.js` | `KPKG_HOME` path resolution, managed tool lookup, board map discovery, `kpkg` bootstrap installer, JSON runner | `resolveManagedToolBinary`, `resolveKpkgBinary`, `discoverBoardMaps`, `runKpkgJson` |
| `src/webExtension.js` | Browser WASM loader, serialized FIFO WASM task queue, VFS sync, 300ms debounced diagnostics, streamed Output runner | `activate`, `deactivate` |

---

## Desktop Process Execution & Lifecycle Patterns

### Direct `ProcessExecution` Tasks

`executeKiranaTask()` in `src/extension.js` spawns `kirana run`, `kirana test`, `kirana check`, `kirana build`, and `kirana build --embedded` via `vscode.ProcessExecution` rather than `ShellExecution`. Bypassing the user's login shell avoids Python `.venv` activation scripts, Conda prompts, or shell aliases intercepting `kirana`, while setting `cwd` to the nearest ancestor containing `kirana.json` (up to 16 parent levels).

### Safe Formatting Without Race Conditions

`formatDocumentWithCli()` writes the buffer snapshot to an OS temporary file, runs `kirana fmt <tmp>` with an 8-second timeout, and verifies `document.version === startVersion` before returning a `vscode.TextEdit`. If the user keeps typing while `kirana fmt` is running, the stale edit is discarded cleanly instead of overwriting newer keystrokes.

### Leak-Free LSP Restarts

During `activate()`, `src/extension.js` pushes a single lifecycle disposable into `context.subscriptions` that stops whichever `LanguageClient` is currently stored in the module-level `client` reference. Calling `restartLspClient()` (on version switch, Workspace Trust grant, or manual restart) stops the previous instance and assigns the new one without accumulating leaked disposables across restarts.

### Per-Root Toolchain Caching

Resolved toolchains are cached in `toolchainCache` keyed by `projectRoot` (or `'__global__'`). Cache entries are invalidated whenever:
- Any `**/kirana.json` file is created, modified, or deleted (`FileSystemWatcher`).
- `kirana.cliPath` or `kirana.lspPath` configuration changes.
- Workspace Trust is granted (`onDidGrantWorkspaceTrust`).
- The user installs, updates, switches versions, or runs `KiranaLang: Restart Language Server`.

---

## DAP Debugger & Inline Values Pipeline

When a debug session starts (`F5` or `kirana.debugFile`), VS Code invokes `DebugAdapterDescriptorFactory.createDebugAdapterDescriptor()`, which resolves the active CLI via `getCliPath()` and launches `<kirana> dap`.

While paused at a breakpoint or step, VS Code calls `KiranaInlineValuesProvider.provideInlineValues(document, viewPort, context)`:
1. Clamps the scan end to `context.stoppedLocation.end.line` so unexecuted lines are skipped.
2. Reads lines `0..endLine` so `maskStringsAndComments()` tracks open `"""` / `'''` triple-quoted blocks even if the viewport starts mid-string.
3. Strips strings and `#` comments into space-preserving masks so column offsets remain exact.
4. Skips imports, keywords/builtins (`KIRANA_KEYWORDS`), type annotations after `:`, and direct function calls followed by `(`, while exposing function parameters on declaration headers (including visibility-prefixed `public`/`saarva`/`ಸಾರ್ವ` declarations).

---

## WebAssembly Execution Serialization (`src/webExtension.js`)

Because a single WebAssembly instance shares one linear memory buffer (`kirana_wasm_buffer`, `kirana_vfs_name_buffer`, `kirana_diag_ptr`), concurrent edit checks and Run commands would race if executed in parallel.

`src/webExtension.js` routes every WASM call through `enqueueWasmTask(fn)`, a promise chain that guarantees strictly sequential access to linear memory:

```mermaid
sequenceDiagram
  participant Editor as VS Code Web Editor
  participant Debounce as 300ms Debounce Map
  participant Queue as enqueueWasmTask (FIFO)
  participant WASM as kirana-playground.wasm

  Editor->>Debounce: onDidChangeTextDocument
  Debounce->>Queue: checkDocumentInternal(doc)
  Queue->>WASM: kirana_vfs_clear + kirana_vfs_set (<=32 files)
  Queue->>WASM: kirana_check(ptr, len, 0)
  WASM-->>Editor: JSON diagnostics -> DiagnosticCollection
  Editor->>Queue: kirana.runFile
  Queue->>WASM: kirana_run(ptr, len, 0)
  WASM-->>Editor: kirana_js_write -> OutputChannel stream
```

---

## Related Guides

- [Pin-Mux Validation Engine](../topics/pinmux-validation-engine.md)
- [Configure Toolchain and Security](../how-to/configure-toolchain-and-security.md)
- [Run in VS Code for the Web and WASM](../how-to/run-in-vscode-web-and-wasm.md)
