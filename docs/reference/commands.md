# Commands, Keybindings, and Menus Reference

Exhaustive reference for every Command Palette command, command ID, keyboard shortcut, and menu entry contributed by `package.json`.

---

## Command Palette Commands

All 23 commands are registered in both the Desktop (`src/extension.js`) and Web (`src/webExtension.js`) entrypoints. On VS Code for the Web, Desktop-only commands display a notice explaining that Desktop VS Code with the KiranaLang CLI is required.

### Execution, Testing, Formatting, and Debugging

| Command Title | Command ID | Desktop | Web | Behavior |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Run Current File` | `kirana.runFile` | Yes | Yes *(WASM)* | Saves dirty `.krn` file and runs `kirana run <file>` via `ProcessExecution` (or streams WASM output on Web) |
| `KiranaLang: Run Project Entry (kirana.json)` | `kirana.runProject` | Yes | Yes *(WASM)* | Runs `kirana run` from the nearest ancestor directory containing `kirana.json` (runs active file on Web) |
| `KiranaLang: Run Test File` | `kirana.testFile` | Yes | Yes *(WASM)* | Runs `kirana test <file>` in a dedicated task terminal (runs active file on Web) |
| `KiranaLang: Check Current File` | `kirana.checkFile` | Yes | Yes *(WASM)* | Runs `kirana check <file>` (or WASM `kirana_check` with diagnostics on Web) |
| `KiranaLang: Debug Current File` | `kirana.debugFile` | Yes | Notice | Saves dirty `.krn` file and launches a `kirana` DAP session (`kirana dap`) with `stopOnEntry: true` |
| `KiranaLang: Format Current File` | `kirana.formatFile` | Yes | Notice | Formats the active `.krn` buffer via `kirana fmt` (also registered as native document formatter) |
| `KiranaLang: Switch Language Profile (en / kn / knu)` | `kirana.switchProfile` | Yes | Yes | Inserts or updates `# kirana: language=en\|kn\|knu` while preserving UTF-8 BOM and `#!` shebang |

### Linting and Language Server

| Command Title | Command ID | Desktop | Web | Behavior |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Lint Current File (KiranaLint)` | `kirana.lintFile` | Yes | Notice | Runs `kiranalint <file> --json` (plus `--kdoc` if `kirana.lint.requireKdoc` is `true`) |
| `KiranaLang: Lint Workspace (KiranaLint)` | `kirana.lintWorkspace` | Yes | Notice | Clears `kiranalint` diagnostics and lints every open workspace folder |
| `KiranaLang: Restart Language Server` | `kirana.restartLsp` | Yes | Yes *(Reset WASM)* | Invalidates toolchain cache and restarts `kirana-lsp` (on Web, resets cached WASM instance and memory) |

### Toolchain Version Management

| Command Title | Command ID | Desktop | Web | Behavior |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Select / Manage Version for Project` | `kirana.manageToolchain` | Yes | Notice | Opens Quick Pick to update, install a version, browse for a local `kirana` binary, or switch among installed versions |
| `KiranaLang: Install Specific Version` | `kirana.installVersion` | Yes | Notice | Fetches GitHub releases (`rvanveshana/kiranalang`), downloads/verifies selected tag into `versions/<tag>`, and pins `kirana.json` |
| `KiranaLang: Update to Latest Version` | `kirana.updateToolchain` | Yes | Notice | Installs the latest release into both `versions/<tag>` and global LocalData, pins project, and restarts `kirana-lsp` |

### Native and Embedded Builds & Board Maps

| Command Title | Command ID | Desktop | Web | Behavior |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Build Native Binary` | `kirana.buildFile` | Yes | Notice | Runs `kirana build <file>` via `ProcessExecution` |
| `KiranaLang: Build Embedded Firmware (.bin / .hex / .elf / .a)` | `kirana.buildEmbedded` | Yes | Notice | Prompts for board map (if unset), `.krn` entry, and format (`.bin`, `.hex`, `.elf`, `.a`, `.o`), then runs `kirana build --embedded` into `dist/` |
| `KiranaLang: Select Embedded Board Map` | `kirana.selectBoardMap` | Yes | Notice | Lists workspace `*.map.json` files plus discovered project/global `kirana-embedded` boards (or file picker) to set the active board map |
| `KiranaLang: Open Visual Board Map Editor` | `kirana.openBoardMapEditor` | Yes | Notice | Opens the active or selected `*.map.json` with custom editor `kirana.boardMapEditor` |

### Ecosystem (`kpkg`), Docs, and Test Reports

| Command Title | Command ID | Desktop | Web | Behavior |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Add Package (kpkg)` | `kirana.addPackage` | Yes | Notice | Installs a package from sidebar item or prompt (`project`, `dev` `-D`, or `global` `-g`); bootstraps `kpkg` automatically |
| `KiranaLang: Remove Package (kpkg)` | `kirana.removePackage` | Yes | Notice | Removes an installed global or project package via `kpkg remove` |
| `KiranaLang: Sync Project Dependencies (kpkg sync)` | `kirana.syncPackages` | Yes | Notice | Runs `kpkg sync --json` in the active trusted project root |
| `KiranaLang: Refresh Ecosystem` | `kirana.refreshEcosystem` | Yes | Notice | Refreshes the `kirana.ecosystemView` Activity Bar tree |
| `KiranaLang: Build Docs (KiranaDoc)` | `kirana.buildDocs` | Yes | Notice | Runs `kiranadoc --config kiranadoc.json --out site` (prompts to install `kiranadoc` via `kpkg` if missing) |
| `KiranaLang: Generate Test Report (KiranaReport)` | `kirana.generateReport` | Yes | Notice | Runs `kiranareport .kirana/artifacts/results.json` (prompts to install `kiranareport` via `kpkg` if missing) |

---

## Default Keybindings

| Command ID | Windows / Linux | macOS | When Clause |
| :--- | :--- | :--- | :--- |
| `kirana.runFile` | `Ctrl+Alt+R` | `Cmd+Alt+R` | `editorLangId == kirana` |
| `kirana.formatFile` | `Shift+Alt+F` | `Shift+Option+F` | `editorLangId == kirana` |

Standard VS Code debugging shortcuts (`F5`, `F10`, `F11`, `Shift+F11`) also work directly for `.krn` files through the registered `kirana` debugger.

---

## Menu Contributions

### Editor Title Bar (`editor/title`, when `resourceLangId == kirana`)

1. `kirana.runFile` (`navigation@1`)
2. `kirana.testFile` (`navigation@2`)
3. `kirana.formatFile` (`navigation@3`)
4. `kirana.debugFile` (`navigation@4`)

### Editor Context Menu (`editor/context`, when `editorLangId == kirana`)

1. `kirana.runFile` (`1_modification@1`)
2. `kirana.formatFile` (`1_modification@2`)
3. `kirana.switchProfile` (`1_modification@3`)

### Ecosystem View Toolbar (`view/title`, when `view == kirana.ecosystemView`)

1. `kirana.addPackage` (`navigation@1`)
2. `kirana.syncPackages` (`navigation@2`)
3. `kirana.refreshEcosystem` (`navigation@3`)

### Ecosystem Item Inline Actions (`view/item/context`)

- `kirana.addPackage` — shown inline on `kiranaGlobalAvailable` and `kiranaProjectAvailable` items.
- `kirana.removePackage` — shown inline on `kiranaGlobalInstalled` and `kiranaProjectInstalled` items.

---

## Status Bar & CodeLens Actions

- **Desktop status bar items** (shown when active editor is `kirana`):
  - Language profile (`kirana.switchProfile`)
  - Toolchain version / install warning (`kirana.manageToolchain`)
  - Quick Run button (`kirana.runFile`)
- **Desktop CodeLens** (line 0 when `kirana.enableCodeLens` is `true`): `▶ Run`, `🐞 Debug`, `✨ Format`, plus `🧪 Run Tests` when the file contains `TestSuite`, `kirana.testing`, or is named `test_*.krn`.
- **Web CodeLens** (line 0 when `kirana.enableCodeLens` is `true`): `▶ Run in Browser (WASM)`, `✓ Check`.

---

## Related Guides

- [Settings Reference](../reference/settings.md)
- [Launch Configuration and Snippets Reference](../reference/launch-and-snippets.md)
- [Tutorial 1: Setup and First Run](../tutorials/01-setup-and-first-run.md)
