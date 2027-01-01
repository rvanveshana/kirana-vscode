# Commands, Settings, Schemas & Snippets Reference

## Command Palette Commands (Desktop + Web Parity)

| Command | Shortcut | Description |
| :--- | :---: | :--- |
| `KiranaLang: Run Current File` | `Ctrl+Alt+R` | Runs active `.krn` file via `kirana run` (or WASM on Web) |
| `KiranaLang: Run Project Entry (kirana.json)` | — | Runs the `entry` file declared in `kirana.json` |
| `KiranaLang: Run Test File` | — | Executes test suite via `kirana test` |
| `KiranaLang: Check Current File` | — | Type-checks & validates via `kirana check` |
| `KiranaLang: Debug Current File` | `F5` | Launches visual DAP line-by-line debugger |
| `KiranaLang: Format Current File` | `Shift+Alt+F` | Formats active `.krn` file via `kirana fmt` |
| `KiranaLang: Build Native Binary` | — | Compiles active `.krn` file AOT via `kirana build` |
| `KiranaLang: Build Embedded Firmware (.bin / .hex / .elf / .a)` | — | Compiles `--embedded` firmware using the active `board.map.json` |
| `KiranaLang: Select Embedded Board Map` | — | Picks active `*.map.json` for embedded builds |
| `KiranaLang: Open Visual Board Map Editor` | — | Opens `*.map.json` in the interactive Visual Pin-Mux Custom Editor |
| `KiranaLang: Switch Language Profile (en / kn / knu)` | — | Switches `# kirana: language=...` header cleanly |
| `KiranaLang: Lint Current File (KiranaLint)` | — | Lints active file with KEP-001/KEP-002 checks |
| `KiranaLang: Lint Workspace (KiranaLint)` | — | Lints entire workspace with KiranaLint |
| `KiranaLang: Select / Manage Version for Project` | — | Switches or pins KiranaLang version in `kirana.json` |
| `KiranaLang: Install Specific Version` | — | Downloads & installs any GitHub release tag |
| `KiranaLang: Update to Latest Version` | — | Updates managed toolchain to latest release |
| `KiranaLang: Restart Language Server` | — | Restarts `kirana-lsp` (or resets WASM runtime on Web) |

## Extension Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `kirana.cliPath` | `"kirana"` | Path to the `kirana` CLI executable |
| `kirana.lspPath` | `"kirana-lsp"` | Path to the `kirana-lsp` Language Server executable |
| `kirana.enableCodeLens` | `true` | Show inline Run / Debug / Format / Test CodeLens above line 1 |
| `kirana.lint.enabled` | `true` | Enable live KEP-001/KEP-002 diagnostics via `kiranalint` |
| `kirana.lint.executablePath` | `""` | Explicit path to `kiranalint` executable (defaults to `PATH`) |
| `kirana.lint.requireKdoc` | `false` | Warn on public classes/functions missing `##` KDoc comments (`D001`) |
| `kirana.wasmUrl` | Official release URL | WebAssembly runtime URL for `vscode.dev` / `github.dev` |

## Bundled Offline JSON Schemas

The extension automatically binds offline JSON Schema autocomplete, hover docs, and validation to:
- `*.map.json` / `board.map.json` → `schemas/board.map.schema.json`
- `kirana.json` → `schemas/kirana.schema.json`

## Built-In Code Snippets

| Prefix | Expands To |
| :--- | :--- |
| `def` / `kriya` / `ಕ್ರಿಯೆ` | Typed function definition (English, Kanglish, Kannada Unicode) |
| `class` | Class with `__init__` and `__str__` |
| `suite` | `kirana.testing.TestSuite` test file template |
| `http` | `kirana.http` JSON handler |
| `emb-main` | Bare-metal `--embedded` firmware superloop (`Pin`, `Uart`, `Delay`) |
| `emb-i2c` | Embedded I2C register read helper (`u8` typed) |
| `emb-buf` | Zero-heap stack-allocated fixed buffer (`array[u8, 8]`) |
