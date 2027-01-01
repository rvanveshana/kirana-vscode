# Changelog

All notable changes to the **KiranaLang VS Code Extension (`kirana-vscode`)** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.7.0] - 2027-01-01

### Added
- **Interactive Visual Pin-Mux & Board Map Custom Editor (`*.map.json`)**: Space-maximized split workspace with interactive 2-sided DIP and 4-sided QFN/LQFP SVG chip diagrams, click-on-chip alternate-function quick assignment, pin search/filtering, and compact icon-only toolbar.
- **Optional Chip Catalog Validation & One-Click Auto-Fix**: Validates unknown pins, alternate-function mismatches (with valid pin hints), duplicate physical pin conflicts across all interfaces, Flash/RAM/clock limits, and MMIO `base`/`bit` register mismatches (works cleanly with or without `board.catalog.json`).
- **Embedded Syntax, Offline Schemas & Build Commands**: Added syntax highlighting & snippets for zero-GC sized types (`u8`..`usize`, `f32`, `f64`, `void`, `array`) and hardware handles (`Pin`, `Uart`, `I2c`, `Spi`, `Pwm`, `Adc`, `Delay`), offline JSON Schema IntelliSense for `board.map.json` and `kirana.json`, and `Build Native Binary` / `Build Embedded Firmware (.bin / .hex / .elf / .a)` commands.
- **Dedicated KiranaDoc Portal**: Standalone documentation site at https://rvanveshana.github.io/kirana-vscode/latest/ with 6 guides and 5 live UI screenshots.
- **Real Logical Test Suite (`test/boardMap.test.js`)**: 19 real Node.js tests covering no-catalog & catalog validation, full CRUD mutations, DIP/QFN chip layout, and cross-board verification.

## [0.6.1] - 2026-12-31

### Security
- Declared `capabilities.untrustedWorkspaces: "limited"` and marked executable/runtime settings (`kirana.cliPath`, `kirana.lspPath`, `kirana.lint.executablePath`, `kirana.wasmUrl`) as restricted in untrusted workspaces.
- Disabled workspace-local `<repo>/zig-out/bin` discovery, `kirana.json` `kiranaVersion` overrides, and workspace-scoped executable settings in untrusted workspaces.
- Added strict semantic version tag validation and target-directory containment checks to prevent path traversal during toolchain lookup and installation.
- Replaced PowerShell string interpolation in ZIP extraction with environment-variable parameter passing (`$env:KIRANA_ZIP_SRC`, `$env:KIRANA_ZIP_DST`), added pre-extraction inspection for `..`, absolute paths, and symlinks across ZIP and TAR archives, and isolated extraction into a temporary staging directory cleaned up in `finally`.
- Enforced `https:` on release API and archive downloads (including redirects, max 5 redirects, 30s timeout) and added optional SHA-256 verification against published release `SHA256SUMS` assets.

### Fixed
- **VS Code for the Web (`src/webExtension.js`)**: Supplied all required KiranaLang WASM `env` imports (`kirana_js_write`, `kirana_js_mono_ms`, `kirana_js_wall_ms`, `kirana_js_sleep`), deduplicated concurrent WASM loads, added VFS/buffer bounds checks (`128` B paths / `256` KiB files), debounced document checks by 300ms, serialized WASM invocations through an async queue, logged errors to the Output channel, honored `kirana.enableCodeLens`, and registered every contributed command (`checkFile` and `switchProfile` natively; clear Desktop-only notices for CLI-backed commands).
- **Kannada Unicode (`knu`) Grammar & Debugger**: Wrapped Kannada keyword, modifier, type, builtin, and boolean rules in Oniguruma Unicode word-boundary lookarounds; expanded function/class declarations (`fn`, `ಕ್ರಿಯೆ`, `ರೂಪ`) for Unicode identifiers; added visibility modifiers, `ಗುರು`, hex/binary/octal/scientific numbers, `##` KDoc comment scoping, and nested `#strings` inside f-string interpolations. Updated `src/debugger.js` with full `knu` keywords, Unicode-aware boundaries, visibility-modifier stripping, and cross-line `"""`/`'''` multiline string tracking.
- **Extension Lifecycle & Multi-Root Support**: Removed unregistered dead completion/hover provider code from `src/extension.js`, fixed per-restart `context.subscriptions` leaks and `startClient`/`deactivate` cleanup, cached resolved toolchains per project root with manifest/config/trust invalidation, scoped `pinProjectVersion` to `WorkspaceFolder`, handled UTF-8 BOMs and `#!` shebangs in profile detection/switching, added `document.version` and `windowsHide` guards in `kirana fmt`, and added `onDidChangeCodeLenses` refresh notifications.
- **KiranaLint Integration (`src/linter.js`)**: Added 15-second timeouts, per-URI/workspace child-process cancellation on re-lint, relative diagnostic path resolution against `cwd`, Windows-only path case normalization, line-length column clamping, configuration-change diagnostic clearing, and error logging for non-`ENOENT` failures.
- **Documentation**: Fixed `README.md` setting names (`kirana.lint.enabled`, `kirana.lint.requireKdoc`) and corrected swapped `kn` (Kanglish) vs `knu` (Kannada Unicode) labels.

### Added
- `.vscodeignore` to keep dev files, tests, and CI workflows out of packaged `.vsix` bundles.
- Automated Node.js unit test suite (`test/extension.test.js` via `npm test`) with zero external devDependencies.
- Cross-platform GitHub Actions CI workflow (`.github/workflows/ci.yml`) on Ubuntu and Windows, and pre-packaging test & tag-matching guards in `.github/workflows/release.yml`.

## [0.6.0] - 2026-12-29

### Added
- Standalone `kirana-vscode` extension repository for Desktop VS Code and VS Code for the Web.
- Live [`kiranalint`](https://github.com/rvanveshana/kiranalint) integration (`KiranaLang: Lint Current File`, `KiranaLang: Lint Workspace`) for KEP-001 style and KEP-002 `##` KDoc diagnostics.
- Native DAP debugging (`kirana dap`) with PyCharm-style inline variable values.
- Per-project KiranaLang toolchain detection, installation, update, and `kirana.json` version pinning.
- Multi-file `kirana-lsp` client, native `kirana fmt` document formatting, direct `ProcessExecution` task runner, CodeLens actions, trilingual snippets, and custom `.krn` file icon.
