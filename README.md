# KiranaLang for Visual Studio Code

[![Version](https://img.shields.io/badge/version-0.6.0-14b8a6.svg)](https://github.com/rvanveshana/kirana-vscode/releases)
[![Docs](https://img.shields.io/badge/docs-KiranaLang-0ea5e9.svg)](https://rvanveshana.github.io/kiranalang/tooling/vscode-extension/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Sponsor: RV Anveshana](https://img.shields.io/badge/sponsor-RV%20Anveshana-8b5cf6.svg)](https://rvanveshana.com)

Official Visual Studio Code extension for **[KiranaLang](https://rvanveshana.github.io/kiranalang/)** — providing syntax highlighting, multi-file Language Server (LSP) intelligence, native DAP debugging with inline variable values, formatting, live KiranaLint static analysis, per-project toolchain management, and browser-based WebAssembly execution for `.krn` projects.

Works on **Desktop VS Code** (Windows, Linux, macOS) and **VS Code for the Web** (`vscode.dev` and `github.dev`).

---

## Quick Start

### 1. Install the Extension

- **VS Code Marketplace**: Search for **KiranaLang** (`rvanveshana.kiranalang`) in the Extensions view (`Ctrl+Shift+X`).
- **From a GitHub Release (`.vsix`)**: Download the `.vsix` package from [Releases](https://github.com/rvanveshana/kirana-vscode/releases) and run:
  ```bash
  code --install-extension kiranalang-0.6.0.vsix
  ```

### 2. Install the KiranaLang Toolchain (Desktop)

When you open a `.krn` file on Desktop VS Code, the extension automatically detects `kirana` and `kirana-lsp` on your system. If they are not installed yet:

- Click **`Install KiranaLang`** in the bottom-right status bar, or run **`KiranaLang: Update to Latest Version`** from the Command Palette (`Ctrl+Shift+P`).
- Managed versions are installed outside your workspace in `%LOCALAPPDATA%\kirana\versions\` (Windows) or `~/.local/kirana/versions/` (Linux/macOS).
- You can also install the CLI and LSP manually from the [KiranaLang Installation Guide](https://rvanveshana.github.io/kiranalang/).

### 3. Optional: Install KiranaLint

For live KEP-001 style checks and KEP-002 `##` KDoc documentation validation, install [`kiranalint`](https://github.com/rvanveshana/kiranalint) and ensure it is on your `PATH` (or set `kirana.lint.executablePath`).

### 4. Embedded Firmware & Visual Pin-Mux Board Map Editor (`*.map.json`)

- **Embedded Syntax & Snippets**: Full highlighting for zero-GC sized types (`u8`, `u16`, `u32`, `i32`, `f32`, `usize`, `void`, `array`) and hardware handles (`Pin`, `Uart`, `I2c`, `Spi`, `Pwm`, `Adc`, `Delay`), plus `emb-main`, `emb-i2c`, and `emb-buf` snippets.
- **Offline JSON Schema IntelliSense**: Built-in autocomplete and validation for `board.map.json` and `kirana.json`.
- **Visual Pin-Mux Custom Editor**: Open any `*.map.json` file with **`KiranaLang: Open Visual Board Map Editor`** (or right-click → *Open With…*) to configure pins, UART/I2C/SPI/PWM/ADC buses, RTOS, USB, Wi-Fi/BLE, and detect pin conflicts live against sibling `board.catalog.json` datasheets — with one-click Raw JSON toggle and **`KiranaLang: Build Embedded Firmware (.bin / .hex / .elf / .a)`**.

---

## Trilingual Language Profiles

KiranaLang supports three source profiles inside `.krn` files. The extension detects the active profile from the top pragma (preserving UTF-8 BOMs and `#!/usr/bin/env kirana` shebang lines), displays it in the status bar, and lets you switch profiles with **`KiranaLang: Switch Language Profile (en / kn / knu)`**.

| Profile | Language | File Pragma | Example |
| :--- | :--- | :--- | :--- |
| **`en`** *(default)* | English | `# kirana: language=en` | `def greet(name: str): print(f"Hello, {name}")` |
| **`kn`** | Kanglish *(Romanized Kannada)* | `# kirana: language=kn` | `kriya namaskara(hesaru: padya): mudrisu(f"Namaskara, {hesaru}")` |
| **`knu`** | Kannada Unicode (`ಕನ್ನಡ`) | `# kirana: language=knu` | `ಕ್ರಿಯೆ ನಮಸ್ಕಾರ(ಹೆಸರು: ಪಠ್ಯ): ಮುದ್ರಿಸು(f"ನಮಸ್ಕಾರ, {ಹೆಸರು}")` |

Syntax highlighting enforces Unicode-aware word boundaries for Kannada (`knu`) identifiers and combining vowel signs so keywords, visibility modifiers (`public`/`private`/`protected`/`internal`, `saarva`/`swanta`/`vansha`/`olage`, `ಸಾರ್ವ`/`ಸ್ವಂತ`/`ವಂಶ`/`ಒಳಗೆ`), types, and builtins never highlight inside longer Kannada words.

---

## Core Features

- **Rich Syntax Highlighting & Snippets**: Full TextMate grammar for English (`en`), Kanglish (`kn`), and Kannada Unicode (`knu`), including `##` KDoc comments, nested f-string expressions, hex/binary/octal/scientific numeric literals, and built-in code snippets (`def`, `class`, `suite`, `http`, `kriya`, `ಕ್ರಿಯೆ`).
- **Multi-File Language Server (`kirana-lsp`)**: Type-aware autocomplete, hover documentation, go-to-definition, signature help, and live workspace diagnostics.
- **Native DAP Debugger & Inline Values**: Launch `kirana dap` directly from VS Code with breakpoints, stepping, call stacks, Locals/Modules scopes, and live inline variable previews while paused (supporting English, Kanglish, Kannada Unicode identifiers, visibility modifiers, and multiline strings).
- **Direct Process Runner & CodeLens**: One-click **Run**, **Debug**, **Format**, and **Run Tests** CodeLens actions at the top of `.krn` files. Commands execute `kirana` directly via `ProcessExecution` so Python virtual environments or shell hooks never hijack execution.
- **Native Formatter (`kirana fmt`)**: Supports `Shift+Alt+F` and VS Code's *Format on Save*, with stale-edit protection if you keep typing while formatting runs.
- **Live KiranaLint Diagnostics**: Runs `kiranalint --json` on file open, save, or across the whole workspace with process cancellation, 15-second timeouts, and optional KEP-002 `##` KDoc enforcement.
- **Per-Project Toolchain Management**: Switch between installed versions, install release tags per project, pin versions in `kirana.json`, or point a workspace folder to a local `kirana` binary.
- **VS Code for the Web (`vscode.dev` / `github.dev`)**: Runs KiranaLang directly in the browser via WebAssembly with multi-file workspace VFS synchronization, 300ms debounced diagnostics, profile switching, and live Output panel execution.

---

## Workspace Trust & Security

This extension declares `untrustedWorkspaces: "limited"` and enforces VS Code Workspace Trust boundaries:

- **In Restricted Mode (untrusted workspaces)**:
  - Workspace-local binaries (`<repo>/zig-out/bin/kirana`) are ignored.
  - `kirana.json` `kiranaVersion` pins are not applied.
  - Workspace-scoped `kirana.cliPath`, `kirana.lspPath`, `kirana.lint.executablePath`, and `kirana.wasmUrl` settings are ignored (only user-level global settings and system `PATH` are used).
- **Safe Toolchain Downloads**:
  - Release downloads enforce `https:` across all redirects (max 5 redirects, 30-second timeout).
  - Version tags are strictly validated against semantic version patterns and confined inside the managed `versions/` directory.
  - Downloaded archives are verified against the release `SHA256SUMS` asset when published, inspected for path traversal (`..`), absolute paths, and symbolic links, and extracted through an isolated staging directory before installation.

---

## Commands & Keybindings

| Command | Shortcut | Desktop | Web | Description |
| :--- | :--- | :---: | :---: | :--- |
| `KiranaLang: Run Current File` | `Ctrl+Alt+R` / `Cmd+Alt+R` | Yes | Yes *(WASM)* | Run the active `.krn` file |
| `KiranaLang: Run Project Entry (kirana.json)` | — | Yes | Yes *(WASM)* | Run the project entry defined in `kirana.json` |
| `KiranaLang: Run Test File` | — | Yes | Yes *(WASM)* | Run tests in the active `.krn` file |
| `KiranaLang: Check Current File` | — | Yes | Yes *(WASM)* | Type-check and syntax-check the active `.krn` file |
| `KiranaLang: Debug Current File` | — | Yes | — | Launch the interactive DAP debugger on the active `.krn` file |
| `KiranaLang: Format Current File` | `Shift+Alt+F` / `Shift+Option+F` | Yes | — | Format the active `.krn` file with `kirana fmt` |
| `KiranaLang: Switch Language Profile (en / kn / knu)` | — | Yes | Yes | Insert or update the `# kirana: language=...` header |
| `KiranaLang: Select / Manage Version for Project` | — | Yes | — | Switch, install, update, or browse for a KiranaLang binary |
| `KiranaLang: Install Specific Version` | — | Yes | — | Download a specific GitHub release into the version cache |
| `KiranaLang: Update to Latest Version` | — | Yes | — | Install the latest release globally and for the current workspace |
| `KiranaLang: Restart Language Server` | — | Yes | Yes *(Reset WASM)* | Restart `kirana-lsp` (or reset the WebAssembly runtime on Web) |
| `KiranaLang: Lint Current File (KiranaLint)` | — | Yes | — | Run `kiranalint` on the active `.krn` file |
| `KiranaLang: Lint Workspace (KiranaLint)` | — | Yes | — | Run `kiranalint` across all workspace folders |

---

## Settings

| Setting | Default | Restricted in Untrusted Workspaces | Description |
| :--- | :--- | :---: | :--- |
| `kirana.cliPath` | `"kirana"` | Yes | Path to the `kirana` CLI executable |
| `kirana.lspPath` | `"kirana-lsp"` | Yes | Path to the `kirana-lsp` language server executable |
| `kirana.enableCodeLens` | `true` | No | Show inline Run / Debug / Format / Test CodeLens actions at the top of `.krn` files |
| `kirana.wasmUrl` | `"https://rvanveshana.github.io/kiranalang/kirana-playground.wasm"` | Yes | WebAssembly runtime URL used by VS Code for the Web |
| `kirana.lint.enabled` | `true` | No | Enable live KEP-001 / KEP-002 diagnostics with `kiranalint` on open and save |
| `kirana.lint.executablePath` | `""` | Yes | Optional explicit path to the `kiranalint` binary (defaults to `kiranalint` on `PATH`) |
| `kirana.lint.requireKdoc` | `false` | No | Warn on public classes and functions missing `##` KEP-002 KDoc docstrings (`D001`) |

---

## Troubleshooting

- **Autocomplete or hover not working on Desktop**: Open the **Output** panel and select **KiranaLang**. If `kirana-lsp` failed to start, verify `kirana-lsp` is installed next to `kirana` or configure `kirana.lspPath`, then run **`KiranaLang: Restart Language Server`**.
- **Workspace `kirana.json` version pin not taking effect**: Check that the current folder is trusted (**Workspaces: Manage Workspace Trust**). Untrusted workspaces intentionally ignore `kirana.json` pins and workspace executable settings.
- **Switching from a pinned version to a custom local build**: Use **`KiranaLang: Select / Manage Version for Project` → `Browse for Local kirana Binary…`**. Selecting a custom binary clears conflicting `kiranaVersion` pins in `kirana.json` and scopes the setting to the active workspace folder.
- **KiranaLint warnings not appearing**: Confirm `kirana.lint.enabled` is `true` and `kiranalint` is available on `PATH` (or via `kirana.lint.executablePath`). Check the **KiranaLang** Output channel for diagnostic messages.

---

## Documentation & Ecosystem

- **VS Code Extension Guide**: [https://rvanveshana.github.io/kiranalang/tooling/vscode-extension/](https://rvanveshana.github.io/kiranalang/tooling/vscode-extension/)
- **KiranaLang Compiler & Docs**: [https://rvanveshana.github.io/kiranalang/](https://rvanveshana.github.io/kiranalang/)
- **KiranaLint Static Analyzer**: [https://rvanveshana.github.io/kiranalint/](https://rvanveshana.github.io/kiranalint/)
- **KiranaDoc Documentation Generator**: [https://rvanveshana.github.io/kiranadoc/](https://rvanveshana.github.io/kiranadoc/)

---

## Sponsors & Support

**KiranaLang for VS Code** is free, open-source software maintained independently by **Ravikirana Byadarahalli**. Sponsors receive visible logo, name, and link credit across our documentation sites, repository READMEs, and releases.

| Tier | Sponsors | How to Sponsor |
| :--- | :--- | :--- |
| **Founding & Platinum** | **[RV Anveshana](https://rvanveshana.com)** — *Open-Source Systems & AI Research* | [Contact RV Anveshana](https://rvanveshana.com/contact/) *(corporate sponsorship, invoices & priority support)* |
| **Gold & Community Backers** | *Your name or company logo here!* | [Support via Razorpay (UPI / Card)](https://razorpay.me/@ravikiranabyadarahalli) |

---

## Contributing

Bug fixes, grammar improvements, tests, and documentation updates are always welcome. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the local development and test workflow.

- **Author**: Ravikirana Byadarahalli
- **Sponsored by**: **[RV Anveshana](https://rvanveshana.com)**
- **License**: [MIT License](LICENSE)
